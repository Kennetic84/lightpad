#!/usr/bin/env node
// Lightpad bridge — zero dependencies. Needs only Node.js 18+.
//  • serves the Lightpad app on http://localhost:8090
//  • WebSocket /ws: receives DMX frames from the app and sends them as Art-Net or sACN (E1.31)
//  • listens for Art-Net / sACN from your console and forwards the control universe to the app
//
//   node bridge/bridge.js [--port 8090] [--bind 0.0.0.0] [--iface 2.0.0.10]
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const dgram = require('dgram');
const os = require('os');
const { spawn, spawnSync } = require('child_process');

const VERSION = '1.6.5';
const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const PORT = +arg('port', 8090);
const BIND = arg('bind', '0.0.0.0');
const IFACE = arg('iface', null);           // local IP of the lighting network card (optional)
const ROOT = path.resolve(__dirname, '..');
const QUIET = args.includes('--quiet');
const log = (...a) => { if(!QUIET) console.log(new Date().toISOString().slice(11, 19), ...a); };

// ─────────────── Art-Net ───────────────
const ARTNET_PORT = 6454;
const ARTNET_ID = Buffer.from('Art-Net\0', 'ascii');
const artSeq = new Map();
function artDmx(universe, data){
  const len = 512; const b = Buffer.alloc(18 + len);
  ARTNET_ID.copy(b, 0);
  b.writeUInt16LE(0x5000, 8);         // OpDmx
  b.writeUInt16BE(14, 10);            // protocol version
  const s = ((artSeq.get(universe) || 0) % 255) + 1; artSeq.set(universe, s);
  b[12] = s;                          // sequence 1..255
  b[13] = 0;                          // physical
  b[14] = universe & 0xff;            // SubUni (sub-net + universe)
  b[15] = (universe >> 8) & 0x7f;     // Net
  b.writeUInt16BE(len, 16);
  Buffer.from(data.buffer, data.byteOffset, Math.min(512, data.length)).copy(b, 18);
  return b;
}
function parseArtDmx(msg){
  if(msg.length < 18 || !msg.subarray(0, 8).equals(ARTNET_ID)) return null;
  if(msg.readUInt16LE(8) !== 0x5000) return null;
  const universe = msg[14] | (msg[15] << 8); const len = msg.readUInt16BE(16);
  return { universe, data: msg.subarray(18, 18 + Math.min(len, 512)) };
}
// ArtPollReply so consoles (grandMA3, Chamsys …) can see Lightpad as a node
function artPollReply(ip){
  const b = Buffer.alloc(239); ARTNET_ID.copy(b, 0); b.writeUInt16LE(0x2100, 8);
  ip.split('.').forEach((v, i) => b[10 + i] = +v); b.writeUInt16LE(ARTNET_PORT, 14);
  b.writeUInt16BE(VERSION.split('.').reduce((a, v) => a * 16 + +v, 0) & 0xffff, 16);
  b.write('Lightpad', 26, 18, 'ascii'); b.write('Lightpad touch light instrument', 44, 64, 'ascii');
  b.write('#0001 [0000] Lightpad OK', 108, 64, 'ascii'); b.writeUInt16BE(1, 172); b[174] = 0x80; b[200] = 0x00; b[211] = 1;
  return b;
}

// ─────────────── sACN / E1.31 ───────────────
const SACN_PORT = 5568;
const CID = crypto.randomBytes(16);
const sacnSeq = new Map();
function sacnPacket(universe, data, sourceName = 'Lightpad', priority = 100, terminate = false){
  const slots = 512; const b = Buffer.alloc(126 + slots);
  // Root layer
  b.writeUInt16BE(0x0010, 0); b.writeUInt16BE(0x0000, 2);
  Buffer.from('ASC-E1.17\0\0\0', 'ascii').copy(b, 4);
  b.writeUInt16BE(0x7000 | (b.length - 16), 16);
  b.writeUInt32BE(0x00000004, 18);
  CID.copy(b, 22);
  // Framing layer
  b.writeUInt16BE(0x7000 | (b.length - 38), 38);
  b.writeUInt32BE(0x00000002, 40);
  b.write(sourceName.slice(0, 63), 44, 64, 'utf8');
  b[108] = priority;
  b.writeUInt16BE(0, 109);             // sync address
  const s = ((sacnSeq.get(universe) || 0) + 1) & 0xff; sacnSeq.set(universe, s); b[111] = s;
  b[112] = terminate ? 0x40 : 0;       // options: bit 6 = Stream_Terminated
  b.writeUInt16BE(universe, 113);
  // DMP layer
  b.writeUInt16BE(0x7000 | (b.length - 115), 115);
  b[117] = 0x02; b[118] = 0xa1;
  b.writeUInt16BE(0x0000, 119); b.writeUInt16BE(0x0001, 121);
  b.writeUInt16BE(slots + 1, 123);
  b[125] = 0;                          // start code
  Buffer.from(data.buffer, data.byteOffset, Math.min(512, data.length)).copy(b, 126);
  return b;
}
function parseSacn(msg){
  if(msg.length < 126 || msg.toString('ascii', 4, 13) !== 'ASC-E1.17') return null;
  if(msg.readUInt32BE(18) !== 4 || msg.readUInt32BE(40) !== 2 || msg[125] !== 0) return null;
  const universe = msg.readUInt16BE(113); const count = msg.readUInt16BE(123) - 1;
  return { universe, data: msg.subarray(126, 126 + Math.min(512, count)), priority: msg[108] };
}
const sacnMulticast = u => `239.255.${(u >> 8) & 0xff}.${u & 0xff}`;

// ─────────────── network helpers ───────────────
function localIPv4(){
  const out = []; for(const [name, list] of Object.entries(os.networkInterfaces())) for(const a of list || []) if(a.family === 'IPv4' && !a.internal) out.push({ name, address: a.address, netmask: a.netmask });
  return out;
}
function broadcastFor(ip){
  const i = localIPv4().find(a => a.address === ip); if(!i) return '255.255.255.255';
  const a = ip.split('.').map(Number), m = i.netmask.split('.').map(Number); return a.map((v, k) => (v & m[k]) | (~m[k] & 255)).join('.');
}

// ─────────────── UDP sockets ───────────────
let tx = null;
function startTx(){
  tx = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  tx.bind(0, IFACE || undefined, () => { tx.setBroadcast(true); try { tx.setMulticastTTL(8); if(IFACE) tx.setMulticastInterface(IFACE); } catch(_){} });
  tx.on('error', e => log('UDP send error:', e.message));
}

let artRx = null, sacnRx = null, sacnJoined = null;
const inputListeners = new Set();
function startArtRx(){
  if(artRx) return; artRx = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  artRx.on('message', (msg, rinfo) => {
    if(msg.length >= 10 && msg.subarray(0, 8).equals(ARTNET_ID) && msg.readUInt16LE(8) === 0x2000){
      const ip = IFACE || (localIPv4()[0] || {}).address; if(ip) tx.send(artPollReply(ip), ARTNET_PORT, rinfo.address); return; }
    const p = parseArtDmx(msg); if(p) inputListeners.forEach(f => f('artnet', p.universe, p.data, rinfo.address));
  });
  artRx.on('error', e => { log('Art-Net receive error:', e.message); artRx = null; });
  artRx.bind(ARTNET_PORT, () => { try { artRx.setBroadcast(true); } catch(_){} log('Listening for Art-Net on port', ARTNET_PORT); });
}
function startSacnRx(universe){
  if(!sacnRx){
    sacnRx = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    sacnRx.on('message', (msg, rinfo) => { const p = parseSacn(msg); if(p) inputListeners.forEach(f => f('sacn', p.universe, p.data, rinfo.address)); });
    sacnRx.on('error', e => { log('sACN receive error:', e.message); sacnRx = null; });
    sacnRx.bind(SACN_PORT, () => { joinSacn(universe); log('Listening for sACN on port', SACN_PORT); });
  } else joinSacn(universe);
}
function joinSacn(u){
  if(!sacnRx || sacnJoined === u) return;
  try { if(sacnJoined != null) sacnRx.dropMembership(sacnMulticast(sacnJoined), IFACE || undefined); } catch(_){}
  try { sacnRx.addMembership(sacnMulticast(u), IFACE || undefined); sacnJoined = u; log('sACN: listening on universe', u, sacnMulticast(u)); }
  catch(e){ log('sACN multicast join failed:', e.message); }
}

// ─────────────── sending ───────────────
const warned = new Set();
// When the app goes away: tell receivers we're done, so nothing stays lit.
// sACN: 3 packets with Stream_Terminated (receivers drop us at once). Art-Net: a black frame.
function terminateOutput(cfg, universes){
  const zero = new Uint8Array(512);
  for(const u of universes){
    if(cfg.proto === 'sacn'){ if(u < 1) continue; const uu = u; const dest = !cfg.dest || cfg.dest === 'multicast' || cfg.dest === '255.255.255.255' ? sacnMulticast(uu) : cfg.dest;
      for(let i = 0; i < 3; i++) tx.send(sacnPacket(uu, zero, cfg.sourceName || 'Lightpad', 100, true), SACN_PORT, dest); }
    else sendUniverse(cfg, u, zero);
  }
}

function sendUniverse(cfg, universe, data){
  if(cfg.proto === 'sacn'){
    if(universe < 1 || universe > 63999){ if(!warned.has(universe)){ warned.add(universe); log(`sACN: universe ${universe} doesn't exist (1–63999) – skipped. Fix the patch.`); } return; }
    const u = universe;
    const dest = !cfg.dest || cfg.dest === 'multicast' || cfg.dest === '255.255.255.255' ? sacnMulticast(u) : cfg.dest;
    tx.send(sacnPacket(u, data, cfg.sourceName || 'Lightpad'), SACN_PORT, dest);
  } else {
    let dest = cfg.dest || '255.255.255.255';
    if(dest === 'broadcast') dest = IFACE ? broadcastFor(IFACE) : '255.255.255.255';
    tx.send(artDmx(universe, data), ARTNET_PORT, dest);
  }
}

// ─────────────── NDI (optional: npm install grandi + NDI runtime) ───────────────
// The app renders, reads the frame back as BGRA (top row first) and sends it here; we publish it as an NDI source.
let grandi = null, grandiError = '';
async function loadGrandi(){
  if(grandi || grandiError) return grandi;
  if(process.env.LIGHTPAD_NDI_MOCK){ grandi = mockGrandi(); return grandi; }
  try { const m = await import('grandi'); grandi = m.default || m; }
  catch(e){ grandiError = 'NDI module missing. Run:  npm install grandi  in the Lightpad folder, and install NDI Tools/Runtime from ndi.video'; log(grandiError, '(' + e.message + ')'); }
  return grandi;
}
// stand-in used by the tests (no NDI SDK in the test machine)
function mockGrandi(){
  return { FourCC: { BGRA: 'BGRA' }, FrameType: { Progressive: 1 }, TIMECODE_SYNTHESIZE: 0,
    send: async o => ({ name: o.name, frames: 0, last: null, async video(f){ this.frames++; this.last = { xres: f.xres, yres: f.yres, fourCC: f.fourCC, stride: f.lineStrideBytes, first: [...f.data.subarray(0, 8)], bytes: f.data.length }; }, destroy(){} }) };
}
async function ndiConfig(c, cfg){
  const want = cfg && cfg.on;
  if(!want){ if(c.ndi){ try { c.ndi.sender.destroy(); } catch(_){} c.ndi = null; log('NDI stopped'); } c.send(JSON.stringify({ t: 'ndi', ok: false, on: false })); return; }
  const g = await loadGrandi();
  if(!g){ c.send(JSON.stringify({ t: 'ndi', ok: false, on: true, error: grandiError })); return; }
  const name = String(cfg.name || 'Lightpad').slice(0, 60);
  if(c.ndi && c.ndi.name === name){ c.ndi.fps = cfg.fps || 30; c.ndi.smooth = cfg.smooth !== false; c.send(JSON.stringify({ t: 'ndi', ok: true, on: true, name })); return; }
  if(c.ndi){ try { c.ndi.sender.destroy(); } catch(_){} }
  // a source with this name may already exist (another Lightpad tab, or an old bridge still running): then try "name 2", "name 3" …
  let lastErr = null;
  for(let k = 1; k <= 5; k++){
    const nm = k === 1 ? name : `${name} ${k}`;
    try {
      const sender = await g.send({ name: nm, clockVideo: false, clockAudio: false });
      c.ndi = { sender, name: nm, busy: false, fps: cfg.fps || 30, smooth: cfg.smooth !== false, frames: 0, dropped: 0 }; ndiPacer(c, c.ndi); log('NDI source started:', nm);
      c.send(JSON.stringify({ t: 'ndi', ok: true, on: true, name: nm })); return;
    } catch(e){ lastErr = e; log('NDI: could not create "' + nm + '":', e.message); }
  }
  c.ndi = null;
  c.send(JSON.stringify({ t: 'ndi', ok: false, on: true, error: 'Could not start NDI: ' + (lastErr && lastErr.message) + ' – is NDI Tools / NDI Runtime installed? Close other Lightpad tabs and old bridge windows (or end "Node.js" in Task Manager) and try again.' }));
}
// Smooth: frames from the browser arrive a bit unevenly (browser → network → here). Instead of passing them on the moment
// they land, a steady clock sends the newest one exactly every 1/fps s, so Resolume gets an even stream (≤ 1 frame later).
function ndiPacer(c, n){
  const t0 = performance.now(); let k = 0;
  const tick = () => {
    if(c.ndi !== n) return;   // stopped / replaced
    const iv = 1000 / (n.fps || 30); k++;
    if(n.smooth && n.latest){ const f = n.latest; n.latest = null; ndiOut(c, n, f.w, f.h, f.data); }
    let next = t0 + k * iv; const now = performance.now(); if(next < now - iv){ k = Math.ceil((now - t0) / iv); next = t0 + k * iv; }   // fell behind: don't burst
    setTimeout(tick, Math.max(0, next - now));
  };
  setTimeout(tick, 0);
}
function ndiFrame(c, buf){
  const n = c.ndi; if(!n) return;
  const w = buf.readUInt16BE(2), h = buf.readUInt16BE(4); const data = buf.subarray(6);
  if(data.length !== w * h * 4) return;
  if(n.smooth){ if(n.latest){ n.dropped++; try { c.send('{"t":"ndiok"}'); } catch(_){} } n.latest = { w, h, data }; return; }   // replaced before it went out: tell the app it's free
  ndiOut(c, n, w, h, data);
}
function ndiOut(c, n, w, h, data){
  // NDI's async send may only "finish" a frame when the NEXT one is sent, so never wait for it:
  // send at once, allow a few frames in flight, and drop rather than queue when it falls behind.
  n.pending = n.pending || 0;
  // the app sends the next frame only when this one is out ("ndiok"), so frames never queue up = no growing delay
  const ack = () => { try { c.send('{"t":"ndiok"}'); } catch(_){} };
  if(n.pending >= 3){ n.dropped++; ack(); return; }
  const frame = { xres: w, yres: h, frameRateN: n.fps * 1000, frameRateD: 1000, pictureAspectRatio: w / h,
    fourCC: grandi.FourCC.BGRA, frameFormatType: grandi.FrameType.Progressive, lineStrideBytes: w * 4, data, timecode: grandi.TIMECODE_SYNTHESIZE };
  n.pending++; n.frames++;
  if(n.frames === 1) log('NDI: first frame sent (' + w + '×' + h + ')');
  let settled = false; const done = () => { if(!settled){ settled = true; n.pending--; ack(); } };
  setTimeout(done, 250);   // a frame that never reports back must not block the stream
  Promise.resolve().then(() => n.sender.video(frame))
    .catch(e => { n.errors = (n.errors || 0) + 1; if(n.errors === 1 || n.errors % 100 === 0) log('NDI send error:', e && e.message || e); })
    .finally(done);
}

// ─────────────── HTTP (serves the app) ───────────────
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.gdtf': 'application/octet-stream', '.xml': 'text/xml' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if(p.startsWith('/ytcache/')) return serveVideo(req, res, p.slice(9));
  if(p === '/') p = '/index.html';
  const file = path.normalize(path.join(ROOT, p));
  if(!file.startsWith(ROOT) || p.includes('..') || /\/(\.|node_modules)/.test(p)){ res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if(err){ res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Ikke fundet'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' }); res.end(buf);
  });
});

// ─────────────── YouTube → video file (Extra tab) ───────────────
// The app can't read YouTube's player, so the bridge downloads the clip with yt-dlp and serves it as a normal video file.
const YT_DIR = path.join(ROOT, 'media-cache');
function serveVideo(req, res, name){
  if(!/^[\w-]+\.mp4$/.test(name)){ res.writeHead(403); return res.end(); }
  const file = path.join(YT_DIR, name);
  fs.stat(file, (err, st) => {
    if(err){ res.writeHead(404); return res.end(); }
    const head = { 'content-type': 'video/mp4', 'accept-ranges': 'bytes', 'access-control-allow-origin': '*' };
    const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
    if(!m){ res.writeHead(200, { ...head, 'content-length': st.size }); return fs.createReadStream(file).pipe(res); }
    const start = m[1] ? +m[1] : Math.max(0, st.size - +m[2]); const end = m[1] && m[2] ? Math.min(+m[2], st.size - 1) : st.size - 1;
    if(start >= st.size){ res.writeHead(416, { 'content-range': `bytes */${st.size}` }); return res.end(); }
    res.writeHead(206, { ...head, 'content-range': `bytes ${start}-${end}/${st.size}`, 'content-length': end - start + 1 });
    fs.createReadStream(file, { start, end }).pipe(res);
  });
}
function ytId(url){
  const m = /^(?:https?:\/\/)?(?:www\.|m\.|music\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})/.exec(String(url || '').trim());
  return m ? m[1] : null;
}
function ytBinary(){
  // yt-dlp next to Lightpad (yt-dlp.exe dropped in the folder) or installed on the PC
  for(const f of ['yt-dlp.exe', 'yt-dlp']){ const p = path.join(ROOT, f); if(fs.existsSync(p)) return p; }
  return process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';
}
// ffmpeg is needed to join YouTube's separate sound and picture into one file (sound on): next to Lightpad or installed
let _ff; function ffmpegPath(){ if(_ff !== undefined) return _ff;
  for(const f of ['ffmpeg.exe', 'ffmpeg']){ const p = path.join(ROOT, f); if(fs.existsSync(p)) return _ff = p; }
  try { const r = spawnSync(process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg', ['-version'], { timeout: 4000 }); _ff = r.status === 0 ? 'ffmpeg' : null; } catch(_){ _ff = null; }
  return _ff; }
function ytFetch(c, url, sound){
  const id = ytId(url); const say = o => c.send(JSON.stringify({ t: 'yt', id, ...o }));
  if(!id){ say({ state: 'error', error: 'That doesn\'t look like a YouTube link.' }); return; }
  const name = id + (sound ? '-s' : ''), out = path.join(YT_DIR, name + '.mp4');
  if(fs.existsSync(out)){ say({ state: 'done', src: '/ytcache/' + name + '.mp4', cached: true, sound: !!sound }); return; }
  fs.mkdirSync(YT_DIR, { recursive: true });
  // picture only: H.264 mp4 up to 1080p, needs no ffmpeg. With sound: picture + sound joined by ffmpeg (up to 1080p);
  // without ffmpeg, YouTube's ready-made file with sound (usually 360p)
  const ff = sound ? ffmpegPath() : null;
  const fmt = !sound ? 'bv*[ext=mp4][vcodec^=avc1][height<=1080]/b[ext=mp4][height<=1080]/b[ext=mp4]'
    : ff ? 'bv*[ext=mp4][vcodec^=avc1][height<=1080]+ba[ext=m4a]/b[ext=mp4][height<=1080]/b[ext=mp4]' : 'b[ext=mp4]/b';
  if(sound && !ff) say({ state: 'note', note: 'No ffmpeg on this PC – fetching the small version with sound. For full quality: winget install Gyan.FFmpeg, then restart the bridge.' });
  const argv = ['--no-playlist', '--newline', '--progress', '-f', fmt, ...(ff ? ['--merge-output-format', 'mp4', ...(ff !== 'ffmpeg' ? ['--ffmpeg-location', ff] : [])] : []),
    '-o', path.join(YT_DIR, name + '.%(ext)s'), '--print', 'after_move:title:%(title)s', 'https://www.youtube.com/watch?v=' + id];
  let title = '', errText = '', p;
  try { p = spawn(ytBinary(), argv, { cwd: ROOT }); } catch(e){ say({ state: 'error', error: 'missing' }); return; }
  say({ state: 'start' }); log('YouTube download:', id);
  let last = 0;
  const onLine = line => {
    const pr = /\[download\]\s+([\d.]+)%/.exec(line); if(pr){ const now = Date.now(); if(now - last > 400){ last = now; say({ state: 'progress', pct: +pr[1] }); } return; }
    if(line.startsWith('title:')) title = line.slice(6).trim();
  };
  let buf = ''; p.stdout.on('data', d => { buf += d; const ls = buf.split(/\r?\n/); buf = ls.pop(); ls.forEach(onLine); });
  p.stderr.on('data', d => { errText = (errText + d).slice(-600); });
  p.on('error', e => { say({ state: 'error', error: e.code === 'ENOENT' ? 'missing' : e.message }); });
  p.on('close', code => {
    if(code === 0 && fs.existsSync(out)){ log('YouTube ready:', title || id); say({ state: 'done', src: '/ytcache/' + name + '.mp4', title, sound: !!sound }); }
    else { const line = errText.split('\n').filter(l => /ERROR/.test(l)).pop() || errText.trim().split('\n').pop()
        || (code === 0 ? 'yt-dlp finished but no mp4 came out' : 'yt-dlp stopped (code ' + code + ') without saying why') + ' – update it (winget upgrade yt-dlp) and install Deno (winget install DenoLand.Deno)';
      log('YouTube error:', line); say({ state: 'error', error: line.replace(/^ERROR:\s*/, '').slice(0, 300) }); }
  });
}

// ─────────────── minimal WebSocket (RFC 6455) ───────────────
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
function wsFrame(payload, opcode){
  const len = payload.length; let head;
  if(len < 126){ head = Buffer.alloc(2); head[1] = len; }
  else if(len < 65536){ head = Buffer.alloc(4); head[1] = 126; head.writeUInt16BE(len, 2); }
  else { head = Buffer.alloc(10); head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2); }
  head[0] = 0x80 | opcode; return Buffer.concat([head, payload]);
}
// XOR-unmask 4 bytes at a time (fast enough for multi-MB video frames)
function unmask(p, m){
  const n = p.length & ~3; const k = m.readUInt32LE(0);
  if(p.byteOffset % 4 === 0){ const u = new Uint32Array(p.buffer, p.byteOffset, n >> 2); for(let i = 0; i < u.length; i++) u[i] ^= k; }   // fast: 4 bytes at a time (big NDI frames)
  else for(let i = 0; i < n; i += 4) p.writeUInt32LE((p.readUInt32LE(i) ^ k) >>> 0, i);
  for(let i = n; i < p.length; i++) p[i] ^= m[i & 3];
}
class WsConn {
  // Chunks are kept in a list and joined once per message: NDI frames are several MB, and joining on every TCP chunk would copy them dozens of times.
  constructor(sock){ this.sock = sock; this.chunks = []; this.total = 0; this.frag = []; this.onmessage = null; this.onclose = null; this.open = true;
    sock.on('data', d => { this.chunks.push(d); this.total += d.length; this.parse(); });
    sock.on('close', () => { this.open = false; this.onclose && this.onclose(); });
    sock.on('error', () => {}); }
  peek(n){ if(this.chunks[0].length < n) { this.chunks = [Buffer.concat(this.chunks, this.total)]; } return this.chunks[0]; }
  parse(){
    for(;;){
      if(this.total < 2) return;
      const h = this.peek(Math.min(14, this.total));
      const fin = h[0] & 0x80, op = h[0] & 0x0f, masked = h[1] & 0x80; let len = h[1] & 0x7f, off = 2;
      if(len === 126){ if(this.total < 4) return; len = this.peek(4).readUInt16BE(2); off = 4; }
      else if(len === 127){ if(this.total < 10) return; len = Number(this.peek(10).readBigUInt64BE(2)); off = 10; }
      if(len > 64 * 1024 * 1024){ this.sock.destroy(); return; }
      const mOff = off; if(masked) off += 4; if(this.total < off + len) return;
      const b = this.chunks.length === 1 ? this.chunks[0] : Buffer.concat(this.chunks, this.total);
      let payload = b.subarray(off, off + len);
      if(masked){ const m = b.subarray(mOff, mOff + 4); payload = Buffer.from(payload); unmask(payload, m); }
      const rest = b.subarray(off + len); this.chunks = rest.length ? [rest] : []; this.total = rest.length;
      if(op === 0x8){ this.close(); return; }
      if(op === 0x9){ this.sock.write(wsFrame(payload, 0xA)); continue; }
      if(op === 0xA) continue;
      if(op === 0 || op === 1 || op === 2){
        if(op !== 0) this.fop = op; this.frag.push(payload);
        if(fin){ const all = this.frag.length === 1 ? this.frag[0] : Buffer.concat(this.frag); this.frag = []; this.onmessage && this.onmessage(all, this.fop === 1); }
      }
    }
  }
  send(data){ if(!this.open) return; const isText = typeof data === 'string'; this.sock.write(wsFrame(isText ? Buffer.from(data) : data, isText ? 1 : 2)); }
  close(){ if(this.open){ try { this.sock.write(wsFrame(Buffer.alloc(0), 0x8)); } catch(_){} this.sock.end(); this.open = false; } }
}

const clients = new Set();
server.on('upgrade', (req, sock) => {
  const key = req.headers['sec-websocket-key'];
  if(!key || (req.headers.upgrade || '').toLowerCase() !== 'websocket'){ sock.destroy(); return; }
  const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
  sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  sock.setNoDelay(true);
  const c = new WsConn(sock); c.cfg = { proto: 'artnet', dest: '255.255.255.255', fps: 40 }; c.frames = 0;
  clients.add(c); log('App connected from', sock.remoteAddress);
  c.send(JSON.stringify({ t: 'info', version: VERSION, ndiAck: true, ifaces: localIPv4().map(i => `${i.name} ${i.address}`), nets: localIPv4().map(i => ({ name: i.name, address: i.address, broadcast: broadcastFor(i.address) })) }));
  c.universes = new Set();
  c.onclose = () => { clients.delete(c); log('App disconnected'); if(c.ndi){ try { c.ndi.sender.destroy(); } catch(_){} c.ndi = null; } if(c.universes.size){ terminateOutput(c.cfg, c.universes); log('Output terminated for', c.universes.size, 'universe(s)'); } };
  c.onmessage = (buf, isText) => {
    if(isText){
      let m; try { m = JSON.parse(buf.toString()); } catch(_){ return; }
      if(m.t === 'relay'){ // tablet ↔ PC: forward touches/state to the other open Lightpads
        const out = JSON.stringify(m); for(const o of clients) if(o !== c) o.send(out); return; }
      if(m.t === 'ndi'){ ndiConfig(c, m); return; }
      if(m.t === 'yt'){ ytFetch(c, m.url, !!m.sound); return; }
      if(m.t === 'ytopen'){ // open the media-cache folder (or show one clip in it) in Explorer / Finder on this PC
        fs.mkdirSync(YT_DIR, { recursive: true });
        const f = m.id && /^[\w-]+$/.test(m.id) ? ['-s', ''].map(x => path.join(YT_DIR, m.id + x + '.mp4')).find(x => fs.existsSync(x)) : null;
        try { if(process.platform === 'win32') spawn('explorer.exe', f ? ['/select,', f] : [YT_DIR], { detached: true, stdio: 'ignore' }).unref();
              else spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', f && process.platform === 'darwin' ? ['-R', f] : [YT_DIR], { detached: true, stdio: 'ignore' }).unref(); } catch(_){}
        log('Opened', f || YT_DIR); return; }
      if(m.t === 'ndistat'){ c.send(JSON.stringify({ t: 'ndistat', frames: c.ndi ? c.ndi.frames : 0, dropped: c.ndi ? c.ndi.dropped : 0, errors: c.ndi ? c.ndi.errors || 0 : 0, mock: c.ndi && c.ndi.sender.last ? c.ndi.sender.last : null })); return; }
      if(m.t === 'config'){
        if(c.universes.size && (m.proto !== c.cfg.proto || m.dest !== c.cfg.dest)){ terminateOutput(c.cfg, c.universes); c.universes.clear(); }
        c.cfg = m; log('Config:', m.proto, '→', m.dest, m.input ? `| in: ${m.input.proto} universe ${m.input.universe}` : '');
        if(m.input){ if(m.input.proto === 'sacn') startSacnRx(Math.max(1, m.input.universe)); else startArtRx(); }
      }
      return;
    }
    // binary NDI frame: 'N''F' u16 width, u16 height, BGRA pixels (top row first)
    if(buf.length > 6 && buf[0] === 78 && buf[1] === 70){ ndiFrame(c, buf); return; }
    // binary DMX frame: 'L''P' u16 count, then [u16 universe][512 bytes] * count
    if(buf.length < 4 || buf[0] !== 76 || buf[1] !== 80) return;
    const n = buf.readUInt16BE(2); let o = 4;
    for(let i = 0; i < n && o + 514 <= buf.length; i++){ const u = buf.readUInt16BE(o); c.universes.add(u); sendUniverse(c.cfg, u, buf.subarray(o + 2, o + 514)); o += 514; }
    c.frames++;
  };
});

// forward console input to every app that asked for that universe
inputListeners.add((proto, universe, data) => {
  for(const c of clients){ const inp = c.cfg && c.cfg.input; if(!inp || inp.proto !== proto) continue;
    const want = proto === 'sacn' ? Math.max(1, inp.universe) : inp.universe; if(universe !== want) continue;
    const now = Date.now(); if(c.lastIn && now - c.lastIn < 20) continue; c.lastIn = now;   // max ~50 Hz to the app
    const out = Buffer.alloc(2 + 512); out.writeUInt16BE(inp.universe, 0); data.copy(out, 2); c.send(out); }
});

function main(){
startTx();
setInterval(() => { for(const c of clients){ if(c.frames){ if(!QUIET) process.stdout.write(`\r${c.frames} frames/5s sendt (${c.cfg.proto})   `); c.frames = 0; } } }, 5000);

server.listen(PORT, BIND, () => {
  console.log(`\n  Lightpad bridge ${VERSION}`);
  console.log(`  Open:  http://localhost:${PORT}`);
  for(const i of localIPv4()) console.log(`         http://${i.address}:${PORT}   (${i.name})`);
  console.log(`  Stop:  Ctrl+C\n`);
});
server.on('error', e => { console.error('Could not start:', e.message); process.exit(1); });
}
if(require.main === module) main();

module.exports = { artDmx, parseArtDmx, sacnPacket, parseSacn, sacnMulticast };

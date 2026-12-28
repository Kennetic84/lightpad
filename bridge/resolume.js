// Resolume remote for Lightpad's Resolume tab. Talks to Resolume's own webserver (Preferences → Webserver → "Enable
// Webserver & REST API", default port 8080) on this PC:
//  • reads the composition and boils it down to what the tab shows: effects on the composition, each layer and the clip
//    that is playing on each layer, with their parameters, on/off, and each layer's blend mode
//  • sets parameters by id (faders, on/off, blend modes, colours) – the newest value wins, nothing queues up
//  • runs the step sequencer here on the PC, close to Resolume, on Lightpad's beat – so it keeps time even if the iPad
//    goes to sleep
'use strict';
const http = require('http');

const S = { host: '127.0.0.1', port: 8080, comp: null, tempoId: null };
const base = () => `http://${S.host}:${S.port}/api/v1`;

// Plain one-shot HTTP request (no keep-alive pool), so the bridge never keeps a connection to Resolume open
function getJson(url, ms = 3000){
  return new Promise((resolve, reject) => {
    const req = http.get(url, { agent: false, headers: { connection: 'close' }, timeout: ms }, res => {
      if(res.statusCode !== 200){ res.resume(); reject(new Error('HTTP ' + res.statusCode)); return; }
      let b = ''; res.setEncoding('utf8'); res.on('data', d => b += d);
      res.on('end', () => { try { resolve(JSON.parse(b)); } catch(e){ reject(e); } });
    });
    req.on('timeout', () => { const e = new Error('timeout'); e.name = 'AbortError'; req.destroy(e); });
    req.on('error', reject);
  });
}

// ── composition → a small tree ──
const KINDS = { ParamRange: 'range', ParamBoolean: 'bool', ParamChoice: 'choice', ParamColor: 'color', ParamState: 'choice' };
function param(name, p){
  if(!p || typeof p !== 'object' || p.id == null || !KINDS[p.valuetype]) return null;
  const o = { id: p.id, name, kind: KINDS[p.valuetype], value: p.value };
  if(o.kind === 'range'){ o.min = typeof p.min === 'number' ? p.min : 0; o.max = typeof p.max === 'number' ? p.max : 1; if(typeof o.value !== 'number') return null; }
  if(o.kind === 'choice'){ if(!Array.isArray(p.options)) return null; o.options = p.options.slice(0, 64); }
  return o;
}
function params(obj){ const out = []; if(obj && typeof obj === 'object') for(const [k, p] of Object.entries(obj)){ const q = param(k, p); if(q) out.push(q); } return out; }
function effects(list){
  return (Array.isArray(list) ? list : []).map((e, i) => ({
    key: String(e.id != null ? e.id : i), name: e.display_name || e.name || 'Effect',
    bypass: e.bypassed && e.bypassed.id != null ? { id: e.bypassed.id, value: !!e.bypassed.value } : null,
    params: [...params(e.params), ...params(e.mixer)],
  }));
}
const nameOf = (x, d) => (x && x.name && typeof x.name === 'object' ? x.name.value : x && x.name) || d;
function simplify(c){
  const scopes = [];
  const v = c.video || {};
  scopes.push({ key: 'comp', title: 'Composition', effects: effects(v.effects), blend: null });
  (c.layers || []).forEach((L, i) => {
    const lv = L.video || {};
    const blendP = lv.mixer && (lv.mixer['Blend Mode'] || lv.mixer.blend_mode || lv.mixer.Blend);
    const blend = param('Blend mode', blendP);
    const layer = { key: 'L' + (i + 1), title: nameOf(L, 'Layer ' + (i + 1)), layer: i + 1, effects: effects(lv.effects), blend };
    if(L.bypassed && L.bypassed.id != null) layer.bypass = { id: L.bypassed.id, value: !!L.bypassed.value };
    scopes.push(layer);
    const clip = (L.clips || []).find(k => k.connected && /^Connected/.test(String(k.connected.value)));
    if(clip && clip.video) scopes.push({ key: 'C' + (i + 1), title: nameOf(clip, 'Clip'), clipOf: i + 1, effects: effects(clip.video.effects), blend: null });
  });
  const tc = c.tempocontroller || {};
  S.tempoId = tc.tempo && tc.tempo.id != null ? tc.tempo.id : null;
  return { name: nameOf(c, 'Composition'), bpm: tc.tempo ? tc.tempo.value : null, scopes };
}

// Only the tempo: the composition can be several MB, so stop reading as soon as the number has gone by, and never parse it all.
// One short request at a time, shared by every device that follows (an open connection could keep Resolume from quitting).
const T = { at: 0, val: null, job: null };
function readTempo(){
  if(T.job) return T.job; if(Date.now() - T.at < 500) return Promise.resolve(T.val);
  return T.job = new Promise((resolve, reject) => {
    let tail = '', done = false; const end = (f, v) => { if(done) return; done = true; T.job = null; T.at = Date.now(); f(v); };
    const req = http.get(base() + '/composition', { agent: false, headers: { connection: 'close' }, timeout: 3000 }, res => {
      if(res.statusCode !== 200){ res.resume(); T.val = null; end(reject, new Error('HTTP ' + res.statusCode)); return; }
      res.setEncoding('utf8');
      res.on('data', d => { if(done) return; tail += d; const m = tempoIn(tail);
        if(m){ T.val = m; end(resolve, m); req.destroy(); } else { const i = tail.lastIndexOf('"tempocontroller"'); tail = i >= 0 && tail.length - i < 4000 ? tail.slice(i) : tail.slice(-20); } });
      res.on('end', () => { T.val = null; end(reject, new Error('no tempo')); }); res.on('error', () => {});
    });
    req.on('timeout', () => { const e = new Error('timeout'); e.name = 'AbortError'; req.destroy(e); });
    req.on('error', e => { T.val = null; end(reject, e); });
  });
}
function tempoIn(s){ const m = /"tempocontroller"\s*:\s*\{[\s\S]*?"tempo"\s*:\s*(\{[^{}]*\})/.exec(s); if(!m) return null; try { const v = +JSON.parse(m[1]).value; return v > 0 ? v : null; } catch(_){ return null; } }

async function fetchComp(){
  const c = await getJson(base() + '/composition');
  S.comp = simplify(c); return S.comp;
}

// ── setting values ──
// Resolume takes new values over its websocket ({ action: 'set', parameter: '/parameter/by-id/<id>', value }) – the same
// way its own web example does. Node 22+ has WebSocket built in; on an older Node we fall back to REST.
let ws = null, wsOpen = false, wsUrl = '', wsQueue = new Map(), wsRetry = 0;
function wsConnect(){
  const url = `ws://${S.host}:${S.port}/api/v1`;
  if(ws && wsUrl === url) return;
  if(ws){ try { ws.close(); } catch(_){} }
  wsUrl = url; wsOpen = false;
  try { ws = new WebSocket(url); } catch(e){ ws = null; return; }
  const me = ws;
  ws.onopen = () => { if(ws !== me) return; wsOpen = true; wsRetry = 0; console.log('Resolume: connected to', url);
    for(const [id, value] of wsQueue) wsSend(id, value); wsQueue.clear(); };
  ws.onmessage = () => {};          // Resolume sends the whole composition here too – the app reads it over REST instead
  ws.onclose = () => { if(ws !== me) return; ws = null; wsOpen = false; };   // no automatic reconnect: the next value opens it again

  ws.onerror = () => {};
}
// Close the connection when nothing has been sent for a few seconds (and the sequencer isn't running), so Lightpad never
// holds Resolume's webserver open – an open connection can keep Resolume from quitting
let wsLast = 0;
setInterval(() => { if(ws && !Q.run && Date.now() - wsLast > 4000){ try { ws.close(); } catch(_){} ws = null; wsOpen = false; } }, 1000).unref();
function wsSend(id, value){
  wsLast = Date.now();
  try { ws.send(JSON.stringify({ action: 'set', parameter: '/parameter/by-id/' + id, value })); return true; } catch(_){ return false; }
}
const pend = new Map(), busy = new Set();
function setParam(id, value){
  id = String(id); if(!/^\d+$/.test(id)) return;
  if(typeof WebSocket === 'function'){
    wsConnect();
    if(wsOpen && wsSend(id, value)) return;
    wsQueue.set(id, value); return;                   // sent as soon as the connection is up (newest value only)
  }
  pend.set(id, value); if(!busy.has(id)) flush(id);
}
async function flush(id){
  busy.add(id);
  while(pend.has(id)){
    const value = pend.get(id); pend.delete(id);
    const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 1500);
    try {
      const r = await new Promise((res, rej) => { const body = JSON.stringify({ value });
        const q = http.request(base() + '/parameter/by-id/' + id, { method: 'PUT', agent: false, headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body), connection: 'close' }, signal: ac.signal },
          x => { x.resume(); res({ ok: x.statusCode < 300, status: x.statusCode }); });
        q.on('error', rej); q.end(body); });
      if(!r.ok && !S.warned){ S.warned = true; console.log('Resolume: could not set a value (HTTP ' + r.status + ') – update Node.js to version 22 or newer'); }
    } catch(e){ if(!S.warned){ S.warned = true; console.log('Resolume: no answer from', base(), '–', e.message); } }
    finally { clearTimeout(t); }
  }
  busy.delete(id);
}

// ── step sequencer (runs here, on Lightpad's beat) ──
// tracks: [{ id, kind: 'fx'|'range'|'bool', steps: [bool…], on, off }] – 'fx' ids are an effect's on/off (bypassed) switch
const Q = { run: false, tracks: [], div: 1, origin: 0, bpm: 120, step: -1, last: new Map(), timer: null };
const nowS = () => Number(process.hrtime.bigint() / 1000n) / 1e6;
function seqConfig(m){
  const wasRun = Q.run;
  Q.tracks = (Array.isArray(m.tracks) ? m.tracks : []).slice(0, 32).filter(t => t && /^\d+$/.test(String(t.id)) && Array.isArray(t.steps));
  Q.div = [0.25, 0.5, 1, 2, 4].includes(+m.div) ? +m.div : 1;    // steps per beat
  if(typeof m.bpm === 'number' && m.bpm > 20 && m.bpm < 400){ Q.bpm = m.bpm; Q.origin = nowS() - (+m.beats || 0) * 60 / Q.bpm; }
  Q.run = !!m.run && Q.tracks.length > 0;
  if(!Q.run && wasRun) for(const t of Q.tracks) restore(t);
  if(Q.run && !Q.timer){ Q.step = -1; Q.timer = setInterval(tick, 4); }
  if(!Q.run && Q.timer){ clearInterval(Q.timer); Q.timer = null; Q.last.clear(); }
  if(Q.run) Q.step = -1;   // re-apply the current step with the new pattern
}
function valueFor(t, on){
  if(t.kind === 'fx') return !on;                    // the switch is "bypassed": on = not bypassed
  if(t.kind === 'bool') return !!on;
  return on ? +t.on : +t.off;
}
function restore(t){ if(t.rest !== undefined) setParam(t.id, t.rest); }
function tick(){
  const beats = (nowS() - Q.origin) * Q.bpm / 60;
  const step = Math.floor(beats * Q.div + 1e-6);
  if(step === Q.step) return; Q.step = step;
  for(const t of Q.tracks){
    const n = t.steps.length; if(!n) continue;
    const on = !!t.steps[((step % n) + n) % n];
    const v = valueFor(t, on), key = String(t.id);
    if(Q.last.get(key) === v) continue;
    Q.last.set(key, v); setParam(t.id, v);
  }
}

// ── messages from the app ──
async function handle(c, m, all = [c]){
  if(m.host !== undefined || m.port !== undefined){
    const h = String(m.host || '127.0.0.1').trim(); if(/^[\w.-]+$/.test(h)) S.host = h;
    const p = +m.port; if(p > 0 && p < 65536) S.port = p;
  }
  if(m.op === 'get'){
    try { const comp = await fetchComp(); S.warned = false; c.send(JSON.stringify({ t: 'rz', ok: true, comp })); }
    catch(e){ c.send(JSON.stringify({ t: 'rz', ok: false, error: e.name === 'AbortError' ? 'timeout' : String(e.message || e) })); }
    return;
  }
  if(m.op === 'tempo'){
    const say = o => { const j = JSON.stringify(o); for(const x of all) x.send(j); };   // one question, the answer goes to every open Lightpad, so the PC and the tablet change together
    if(T.job) return;
    try { const bpm = await readTempo(); if(bpm) say({ t: 'rz', ok: true, tempo: bpm }); }
    catch(_){ say({ t: 'rz', ok: false, tempo: null }); }
    return;
  }
  if(m.op === 'set'){ setParam(m.id, m.value); return; }
  if(m.op === 'bpm'){ if(S.tempoId != null && m.bpm > 20 && m.bpm < 500) setParam(S.tempoId, +(+m.bpm).toFixed(2)); return; }
  if(m.op === 'seq'){ seqConfig(m); return; }
}

module.exports = { handle, simplify, tempoIn, _Q: Q, _S: S };

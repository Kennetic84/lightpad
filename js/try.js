// "Prøv plugins" – a small FFGL-like host in the browser. It runs the very same GLSL as the Resolume plugins
// (pulled out of ffgl/src by ffgl/extract_shaders.py into plugin-shaders.js), and mirrors each plugin's C++ part
// (passes, beat logic, rings, shells) in JavaScript, so what you see here is what the plugin does in Resolume.
import { SH } from './plugin-shaders.js';

const $ = s => document.querySelector(s);
const cv = $('#view');
const gl = cv.getContext('webgl2', { alpha: false, preserveDrawingBuffer: true, antialias: false });
if(!gl){ $('#msg').textContent = 'Your browser cannot run WebGL2. Try Chrome or Safari (iOS 15+).'; throw new Error('no webgl2'); }
const FLOAT_OK = !!gl.getExtension('EXT_color_buffer_float');
gl.getExtension('OES_texture_float_linear');
let W = 768, H = 432;

// ── GL helpers ──
const progCache = {};
function prog(name){
  if(progCache[name]) return progCache[name];
  const mk = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
    if(!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(name + ': ' + gl.getShaderInfoLog(o)); return o; };
  const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, (name.endsWith('_FS') && SH[name.replace(/_FS$/, '_VS')]) || SH.VS)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, SH[name])); gl.linkProgram(p);
  if(!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ': ' + gl.getProgramInfoLog(p));
  p._t = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for(let i = 0; i < n; i++){ const u = gl.getActiveUniform(p, i); p._t[u.name.replace(/\[0\]$/, '')] = u; }
  return (progCache[name] = p);
}
const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,0,1, 0,0, 1,-1,0,1, 1,0, -1,1,0,1, 0,1, 1,1,0,1, 1,1]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0);
gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16);
function target(w, h, float){   // float: 1 = half floats, 2 = full floats read pixel by pixel
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  const fl = float && FLOAT_OK;
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, fl ? (float === 2 ? gl.RGBA32F : gl.RGBA16F) : gl.RGBA8, w, h, 0, gl.RGBA, fl ? (float === 2 ? gl.FLOAT : gl.HALF_FLOAT) : gl.UNSIGNED_BYTE, null);
  [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, float === 2 ? gl.NEAREST : gl.LINEAR));
  [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
  const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { t, f, w, h, free(){ gl.deleteTexture(t); gl.deleteFramebuffer(f); } };
}
// draw a pass: into a target (or the screen), with textures and uniforms
function pass(name, to, texs, uni, copies = 0){   // copies: that many small squares instead of the whole picture
  const p = prog(name); gl.useProgram(p);
  gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null);
  gl.viewport(to && to.x || 0, 0, to ? to.w : W, to ? to.h : H);
  texs.forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
  for(const [k, v] of Object.entries(uni)){
    const u = p._t[k]; if(!u) continue; const l = gl.getUniformLocation(p, u.name);
    if(u.type === gl.SAMPLER_2D || u.type === gl.INT) gl.uniform1i(l, v);
    else if(u.size > 1) (u.type === gl.FLOAT_VEC4 ? gl.uniform4fv(l, v) : gl.uniform1fv(l, v));
    else if(Array.isArray(v)) (v.length === 2 ? gl.uniform2f(l, v[0], v[1]) : v.length === 4 ? gl.uniform4f(l, ...v) : gl.uniform3f(l, v[0], v[1], v[2]));
    else gl.uniform1f(l, v);
  }
  if(copies) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, copies); else gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}

// ── the clip going in ──
const inTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, inTex);
[gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR));
[gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach(k => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
const sc = document.createElement('canvas'); const s2 = sc.getContext('2d');
let source = 'dj', video = null;
function drawDJ(t){
  const w = sc.width, h = sc.height, k = w / 640;
  const g = s2.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0a0614'); g.addColorStop(1, '#1c0a36'); s2.fillStyle = g; s2.fillRect(0, 0, w, h);
  [[255, 40, 120], [60, 120, 255], [255, 180, 40]].forEach((c, i) => { const x = (100 + i * 220 + 60 * Math.sin(t * 2 + i)) * k;
    s2.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},.22)`; s2.beginPath(); s2.moveTo(x, 0); s2.lineTo(x - 70 * k, h); s2.lineTo(x + 70 * k, h); s2.fill(); });
  s2.fillStyle = '#14141c'; s2.fillRect(180 * k, 250 * k, 280 * k, 110 * k); s2.fillStyle = '#5a5a6e'; s2.fillRect(180 * k, 246 * k, 280 * k, 6 * k);
  const cx = (320 + 40 * Math.sin(t * 3.2)) * k, bob = 8 * Math.abs(Math.sin(t * 6.5)) * k, arm = Math.sin(t * 6.5) * 40 * k;
  s2.fillStyle = '#d2aa8c'; s2.beginPath(); s2.ellipse(cx, 143 * k - bob, 22 * k, 23 * k, 0, 0, 7); s2.fill();
  s2.fillStyle = '#288cc8'; s2.fillRect(cx - 48 * k, 165 * k - bob, 96 * k, 95 * k);
  s2.strokeStyle = '#d2aa8c'; s2.lineWidth = 16 * k; s2.lineCap = 'round';
  s2.beginPath(); s2.moveTo(cx + 40 * k, 175 * k - bob); s2.lineTo(cx + 80 * k, 120 * k - bob - arm); s2.stroke();
  s2.beginPath(); s2.moveTo(cx - 40 * k, 175 * k - bob); s2.lineTo(cx - 70 * k, 230 * k); s2.stroke();
  s2.fillStyle = '#040408'; for(let i = 0; i < 9; i++){ const x = (30 + i * 72) * k, y = (330 + 6 * Math.sin(t * 6.5 + i)) * k; s2.beginPath(); s2.ellipse(x, y + 9 * k, 22 * k, 31 * k, 0, 0, 7); s2.fill(); }
}
function drawBlobs(t){
  const w = sc.width, h = sc.height; s2.fillStyle = '#000'; s2.fillRect(0, 0, w, h);
  [['80,120,255', 0], ['255,140,40', 1], ['255,255,255', 2]].forEach(([c, i]) => {
    const x = w / 2 + w * .31 * Math.sin(t * 1.3 + i * 2.1), y = h / 2 + h * .33 * Math.cos(t * 1.7 + i), r = h * .4;
    const g = s2.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${c},1)`); g.addColorStop(.45, `rgba(${c},.9)`); g.addColorStop(1, `rgba(${c},0)`);
    s2.fillStyle = g; s2.fillRect(0, 0, w, h); });
}
function drawText(t){
  const w = sc.width, h = sc.height; const g = s2.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, '#f20'); g.addColorStop(.35, '#fd0'); g.addColorStop(.65, '#0cf'); g.addColorStop(1, '#a0f'); s2.fillStyle = g; s2.fillRect(0, 0, w, h);
  s2.fillStyle = 'rgba(0,0,0,.55)'; for(let i = 0; i < 12; i++) s2.fillRect(((i * 97 + t * 160) % (w + 80)) - 80, 0, 40, h);
  s2.fillStyle = '#fff'; s2.font = `bold ${h * .2}px system-ui, sans-serif`; s2.textAlign = 'center'; s2.fillText('ODEOLOGY', w / 2 + Math.sin(t) * w * .05, h * .58);
}
// test pattern: white lines sweeping across on the beat – a new direction every bar
function drawLines(t){
  const w = sc.width, h = sc.height, bt = beatsNow(), bar = Math.floor(bt / 4), ph = bt - Math.floor(bt);
  s2.fillStyle = '#000'; s2.fillRect(0, 0, w, h);
  const e = 1 - Math.pow(1 - ph, 2), lw = h * .09;
  const glow = (x0, y0, x1, y1) => { const g = s2.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); return g; };
  s2.save();
  switch(bar % 5){
    case 0: { const x = -lw + e * (w + 2 * lw); s2.fillStyle = glow(x - lw, 0, x + lw, 0); s2.fillRect(x - lw, 0, lw * 2, h); break; }           // sweep left to right
    case 1: { const y = -lw + e * (h + 2 * lw); s2.fillStyle = glow(0, y - lw, 0, y + lw); s2.fillRect(0, y - lw, w, lw * 2); break; }           // top to bottom
    case 2: { [-1, 1].forEach(d => { const x = w / 2 + d * e * (w / 2 + lw); s2.fillStyle = glow(x - lw, 0, x + lw, 0); s2.fillRect(x - lw, 0, lw * 2, h); }); break; }   // centre out
    case 3: { s2.translate(w / 2, h / 2); s2.rotate(-Math.PI / 4); const L = Math.hypot(w, h), x = -L / 2 + e * L; s2.fillStyle = glow(x - lw, 0, x + lw, 0); s2.fillRect(x - lw, -L, lw * 2, L * 2); break; }   // diagonal
    default: { const r = e * Math.hypot(w, h) * .55; s2.strokeStyle = '#fff'; s2.lineWidth = lw; s2.shadowColor = '#fff'; s2.shadowBlur = lw; s2.beginPath(); s2.arc(w / 2, h / 2, r, 0, 7); s2.stroke(); }   // ring
  }
  s2.restore();
}
// ── Lightpad's own visuals as the picture going in: its engine runs here on a canvas of its own ──
const LP = { E: null, fx: 'glow', pal: 0, canvas: null, EFFECTS: null, PALETTES: null, hexToRgb: null, loading: null, t0: performance.now() / 1000 };
async function lpLoad(){
  if(LP.E) return true; if(LP.loading) return LP.loading;
  LP.loading = (async () => {
    try {
      const [{ Engine }, fxm, pm] = await Promise.all([import('./engine.js'), import('./effects.js'), import('./palettes.js')]);
      LP.EFFECTS = fxm.EFFECTS.filter(e => e.cat !== 'media' && !e.custom); LP.PALETTES = pm.PALETTES; LP.hexToRgb = pm.hexToRgb;
      LP.canvas = document.createElement('canvas'); LP.canvas.width = W; LP.canvas.height = H;
      LP.E = new Engine(LP.canvas);
      if(!LP.EFFECTS.find(e => e.id === LP.fx)) LP.fx = LP.EFFECTS[0].id;
      $('#lpfx').innerHTML = LP.EFFECTS.map(e => `<option value="${e.id}"${e.id === LP.fx ? ' selected' : ''}>${e.name}</option>`).join('');
      $('#lppal').innerHTML = LP.PALETTES.map((p, i) => `<option value="${i}"${i === LP.pal ? ' selected' : ''}>${p.name}</option>`).join('');
      return true;
    } catch(e){ showErr(e); return false; }
  })();
  return LP.loading;
}
// a few "fingers" wander over the pad, so touch effects have something to draw
const lpTouch = new Float32Array(40), lpVel = new Float32Array(20), lpRel = new Float32Array(20).fill(-1);
function drawLightpad(t){
  const E = LP.E; if(!E) return false;
  if(LP.canvas.width !== W || LP.canvas.height !== H){ LP.canvas.width = W; LP.canvas.height = H; E.resize(W, H); }
  for(let i = 0; i < 3; i++){ const a = t * (.31 + i * .17) + i * 2.1;
    lpTouch[i * 4] = .5 + .34 * Math.sin(a); lpTouch[i * 4 + 1] = .5 + .3 * Math.sin(a * 1.37 + i); lpTouch[i * 4 + 2] = 1; lpTouch[i * 4 + 3] = 1; lpVel[i * 2] = .5; }
  const bt = beatsNow();
  const st = { time: t - LP.t0, dt: 1 / 60, beat: bt - Math.floor(bt), bar: (bt / 4) % 1, bpm: tempo.bpm, beatCount: Math.floor(bt), touchArr: lpTouch, velArr: lpVel, relArr: lpRel,
    palette: LP.PALETTES[LP.pal].c.map(LP.hexToRgb), faders: { master: 1, size: .4, heat: .5, trails: .35, flow: .5, speed: .45, density: .5 } };
  const P = E.effectProgram(LP.fx); if(!P) return false;
  const g = E.gl; g.bindVertexArray(E.vao); E.target(null); g.disable(g.BLEND); g.useProgram(P.p); E.setCommon(P.u, st);
  if(P.u.uOpacity) g.uniform1f(P.u.uOpacity, 1);
  if(P.u.uText){ E.tex(3, E.textTex || E.blackTex()); g.uniform1i(P.u.uText, 3); g.uniform1f(P.u.uTextAspect, E.textAspect || 8); }
  if(P.u.uCdTex) E.bindCountdown(P.u, st);
  if(P.u.uFwTrail) g.uniform1f(P.u.uFwTrail, .55); if(P.u.uCdX) g.uniform1f(P.u.uCdX, .5); if(P.u.uCdTouch) g.uniform1f(P.u.uCdTouch, 1); if(P.u.uNU) g.uniform1i(P.u.uNU, 0);
  if(P.u.uMedia){ E.tex(2, E.blackTex()); g.uniform1i(P.u.uMedia, 2); g.uniform2f(P.u.uMediaSize, 1, 1); g.uniform1f(P.u.uHasMedia, 0); }
  E.draw();
  return true;
}
function updateInput(t){
  gl.bindTexture(gl.TEXTURE_2D, inTex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  if((source === 'cam' || source === 'file') && video && video.readyState >= 2){
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video); return; }
  if(sc.width !== W || sc.height !== H){ sc.width = W; sc.height = H; }
  if(source === 'lp' && drawLightpad(t)){ gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, LP.canvas); return; }
  if(source === 'blobs') drawBlobs(t); else if(source === 'text') drawText(t); else if(source === 'lines') drawLines(t); else drawDJ(t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sc);
}

// ── beat (BPM + tap) ──
const tempo = { bpm: 128, origin: performance.now() / 1000 };
const beatsNow = () => (performance.now() / 1000 - tempo.origin) * tempo.bpm / 60;
// LP Strings, Variation: where the next hit lands and what kind of music it is (the same as Listen in LPStrings.cpp)
function heard(s, dt, kick, focus){
  let flux = 0, lo = 0, hi = 0; const b = s.bands, e = x => 1 - Math.exp(-dt / x);
  for(let i = 0; i < 96; i++){ const d = b[i] - s.was[i]; s.was[i] = b[i]; if(i >= 30 && d > 0) flux += d; if(i < 22) lo += b[i] / 22; if(i >= 58) hi += b[i] / 38; }
  s.low += (Math.min(1, lo * 2) - s.low) * e(1.2); s.treble += (Math.min(1, hi * 2.6) - s.treble) * e(1.2); flux /= 66; s.sinceStab += dt; s.sinceKick += dt;
  if(kick){ const reach = .5 - .24 * focus; let x = s.lastX; for(let k = 0; k < 8 && Math.abs(x - s.lastX) < reach * .45; k++) x = (rnd() * 2 - 1) * reach;
    s.lastX = x; s.kh ^= 1; s.hill[s.kh ^ 1].to = 0; s.hill[s.kh] = { x, w: .05 + .13 * rnd(), to: 1 + .6 * rnd(), a: s.hill[s.kh].a * .3 }; s.sinceKick = 0; }
  else if(s.sinceStab > .16 && flux > s.flux * 2.2 + .012 && s.sinceKick > .09){ s.sh ^= 1; const q = 2 + s.sh; s.hill[q] = { x: (rnd() < .5 ? -1 : 1) * (.1 + rnd() * (.6 - .28 * focus)), w: .02 + .04 * rnd(), to: .7 + .7 * rnd(), a: s.hill[q].a * .3 }; s.sinceStab = 0; }
  s.flux += (flux - s.flux) * e(.8);
  s.hill.forEach((h, i) => { h.to *= Math.exp(-dt / (i < 2 ? .42 : .22)); h.a += (h.to - h.a) * e(h.to > h.a ? .035 : .09); });
  s.calm += ((s.sinceKick > 1.6 ? 1 : 0) - s.calm) * e(s.sinceKick > 1.6 ? 1.5 : .25);
}
function trig(rate){        // like lp::Trigger on BPM: hit counter, seconds since the hit, seconds per hit
  const spb = 60 / tempo.bpm, bh = beatsNow() * rate, hit = Math.floor(bh);
  return { hit, since: (bh - hit) * spb / rate, per: spb / rate, beats: beatsNow() };
}
const columns = v => Math.min(20, Math.max(1, 1 + Math.floor(v * 19 + .5)));
let rngSeed = 12345; const rnd = () => { rngSeed ^= rngSeed << 13; rngSeed ^= rngSeed >>> 17; rngSeed ^= rngSeed << 5; return ((rngSeed >>> 0) & 0xFFFFFF) / 0x1000000; };

// this page has no sound, so the plugins that follow the music get a made-up track on the tempo: kick, bass line, melody and hats.
// Gives n bands from bass (0) to treble (1), each 0..1, and follows them up and down like lp::Bands
function music(v, n, dt, rise, fall){
  const bt = beatsNow(), ph = bt - Math.floor(bt), b2 = (bt * 2) % 1, st = Math.floor(bt * 2), off = (bt + .5) % 1, ku = 1 - Math.exp(-dt / rise), kd = 1 - Math.exp(-dt / fall);
  const out = v && v.length === n ? v : new Float32Array(n), hump = (x, c, w) => Math.exp(-((x - c) ** 2) / (w * w));
  for(let i = 0; i < n; i++){ const x = n > 1 ? i / (n - 1) : 0; let s = hump(x, 0, .12) * Math.exp(-ph * 4) + .75 * hump(x, .16 + .03 * (st * 5 % 4), .06) * Math.exp(-b2 * 2);
    for(let m = 0; m < 3; m++) s += .8 * hump(x, .3 + ((st * 7 + m * 11) % 17) * .025, .04) * Math.exp(-b2 * 1.6) * (.5 + .5 * Math.sin(bt * .35 + m * 2));
    s += .7 * hump(x, .88, .14) * Math.exp(-off * 6) * (.6 + .4 * Math.sin(i * 12.9 + st)); s = Math.min(1, Math.max(0, s)); out[i] += (s - out[i]) * (s > out[i] ? ku : kd); }
  return out;
}
const RATES = [['2 bars', .125], ['1 bar', .25], ['1/2 bar', .5], ['1 beat', 1], ['1/2 beat', 2], ['1/4 beat', 4]];

// ── the plugins: parameters as in Resolume, and what each does per frame ──
const f = (name, def) => ({ name, def, kind: 'f' });
const o = (name, def, opts) => ({ name, def, kind: 'o', opts });
const WALL = [['Even columns', 0], ['4 + 5 + 4 modules', 1]];
const b = (name, def) => ({ name, def, kind: 'b' });
const RATE6 = [['1 bar', .25], ['1/2 bar', .5], ['1 beat', 1], ['1/2 beat', 2], ['1/4 beat', 4], ['1/8 beat', 8]];

const PLUGINS = {
  LPFire: { title: 'LP Fire', clip: 'dj', params: [f('Shape - Movement', .5), f('Ignite easily', .5), f('Fire strength', .7), f('Flame height', .5), f('Turbulence', .5), f('Colour (fire - gas)', 0), f('Image', .8), f('White-hot core', .25)],
    init(s){ const hw = W / 2, hh = H / 2; s.heat = [target(hw, hh, 1), target(hw, hh, 1)]; s.prev = target(hw, hh, 1); s.cur = 0; s.t = 0; },
    free(s){ s.heat.forEach(x => x.free()); s.prev.free(); },
    frame(s, P, dt){ s.t += dt; const h = s.heat;
      pass('LPFire_HEAT_FS', h[1 - s.cur], [inTex, h[s.cur].t, s.prev.t], { InputTexture: 0, HeatTex: 1, PrevTex: 2, MaxUV: [1, 1], Texel: [1 / h[0].w, 1 / h[0].h], InTexel: [1 / W, 1 / H],
        Time: s.t % 1000, Dt: dt, Source: P[0], Sens: P[1], Amount: P[2], Height: P[3], Turb: P[4] });
      pass('LPFire_PREV_FS', s.prev, [inTex], { InputTexture: 0, MaxUV: [1, 1] });
      s.cur = 1 - s.cur;
      pass('LPFire_OUT_FS', null, [inTex, h[s.cur].t], { InputTexture: 0, HeatTex: 1, MaxUV: [1, 1], Colour: P[5], Image: P[6], White: P[7] }); } },

  LPFire2: { title: 'LP Fire 2', clip: 'dj', params: [f('Shape - Movement', .3), f('Only outlines', .35), f('Ignite easily', .5), f('Fire strength', .7), f('Floor fire', .5), f('Flame height', .5), f('Speed', .4), f('Turbulence', .6), f('Swirl', .6), f('Fine detail', .6), f('Wind', .5),
      o('Colour', 0, [['Natural fire', 0], ['Gas (blue)', 1], ['Deep red', 2], ['White', 3], ['Own colour', 4]]), f('Own colour (hue)', 0), f('White-hot core', .3), f('Thin outlines', 0), f('Glow', .4), f('Smoke', 0), f('Embers', .25), f('Heat haze', .3), f('Image', 0), f('On hit', .3), o('Rate', 1, RATES), f('Brightness', .5)],
    init(s){ const a = W / H, vh = Math.min(180, Math.max(72, H >> 1)), hh = Math.min(720, Math.max(72, H)), bh = Math.max(27, Math.floor(hh / 6)), two = (w, h, k) => [target(w, h, k), target(w, h, k)];
      s.vel = two(vh * a, vh, 1); s.prs = two(vh * a, vh, 1); s.tmp = target(vh * a, vh, 1); s.heat = two(hh * a, hh, 1); s.prev = target(hh * a, hh, 1); s.emb = two(64, 16, 2); s.blur = two(bh * a, bh, 1);
      s.cv = s.cp = s.ch = s.ce = s.t = s.kick = s.push = 0; s.last = null; s.fresh = true; },
    free(s){ [...s.vel, ...s.prs, s.tmp, ...s.heat, s.prev, ...s.emb, ...s.blur].forEach(x => x.free()); },
    frame(s, P, dt0){ const real = Math.min(dt0, 1 / 25), t = trig(P[21]); if(t.hit !== s.last){ if(s.last !== null) s.kick = 1; s.last = t.hit; }
      s.kick *= Math.exp(-real / .28); s.push += (s.kick - s.push) * (1 - Math.exp(-real / .05));
      const Dt = real * (.15 + P[6] * P[6] * 3.2 + P[6] * .5), A = W / H, hit = s.push * P[20], Px = [1 / s.tmp.w, 1 / s.tmp.h], n = 'LPFire2_', T = s.t = (s.t + Dt) % 2048, prevK = k => pass(n + 'PREV_FS', s.prev, [inTex], { InputTexture: 0, MaxUV: [1, 1], K: k });
      if(s.fresh){ prevK(1); s.fresh = false; }
      pass(n + 'CURL_FS', s.tmp, [s.vel[s.cv].t], { V: 0, Px });
      pass(n + 'VEL_FS', s.vel[1 - s.cv], [s.vel[s.cv].t, s.heat[s.ch].t, s.tmp.t], { V: 0, H: 1, C: 2, Px, A, Dt, T, Lift: 4 + P[5] * 9, Push: hit * 1.4, Bed: P[4] * 16, Turb: P[7] * P[7] * 34, Swirl: P[8] * 9, Wind: (P[10] - .5) * 3 }); s.cv = 1 - s.cv;
      pass(n + 'DIV_FS', s.tmp, [s.vel[s.cv].t, s.heat[s.ch].t], { V: 0, H: 1, Px, Puff: 1.6 + hit * 5 });
      for(let i = 0; i < 22; i++){ pass(n + 'PRS_FS', s.prs[1 - s.cp], [s.prs[s.cp].t, s.tmp.t], { P: 0, D: 1, Px, K: .995 }); s.cp = 1 - s.cp; }
      pass(n + 'GRAD_FS', s.vel[1 - s.cv], [s.vel[s.cv].t, s.prs[s.cp].t], { V: 0, P: 1, Px }); s.cv = 1 - s.cv;
      pass(n + 'HEAT_FS', s.heat[1 - s.ch], [inTex, s.heat[s.ch].t, s.vel[s.cv].t, s.prev.t], { InputTexture: 0, H: 1, V: 2, Prev: 3, MaxUV: [1, 1], Px: [1 / s.prev.w, 1 / s.prev.h], A, Dt, T, Kick: hit, Rise: .15 + P[5] * 1.1, Source: P[0], Outl: P[1], Sens: P[2], Amount: P[3], Floor: P[4],
        Cool: 1 / (.1 + Math.pow(P[5], 1.4) * .85), Detail: P[9], Smoke: P[16] }); s.ch = 1 - s.ch;
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); prevK(1 - Math.exp(-real / .1)); gl.disable(gl.BLEND);
      pass(n + 'EMB_FS', s.emb[1 - s.ce], [s.emb[s.ce].t, s.heat[s.ch].t, s.vel[s.cv].t], { E: 0, H: 1, V: 2, A, Dt, T, Fr: (s.t * 60) % 997 }); s.ce = 1 - s.ce;
      pass(n + 'BLUR_FS', s.blur[0], [s.heat[s.ch].t], { S: 0, D: [.016 / A, 0], First: 1 }); pass(n + 'BLUR_FS', s.blur[1], [s.blur[0].t], { S: 0, D: [0, .016], First: 0 });
      const look = { Mode: P[11], Hue: P[12], Core: P[13] };
      pass(n + 'OUT_FS', null, [inTex, s.heat[s.ch].t, s.blur[1].t], { ...look, InputTexture: 0, H: 1, B: 2, MaxUV: [1, 1], Px: [1 / s.prev.w, 1 / s.prev.h], A, T, Thin: P[14], Glow: P[15], Smoke: P[16], Haze: P[18], Image: P[19], Bright: P[22] * 2 });
      const c = Math.floor(P[17] * P[17] * 1024); if(c){ gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); pass(n + 'EMBD_FS', null, [s.emb[s.ce].t, s.vel[s.cv].t], { ...look, E: 0, V: 1, A, T, Size: .0075, K: P[22] * 2 }, c); gl.disable(gl.BLEND); } } },

  LPFireworks: { title: 'LP Fireworks', clip: 'dj', params: [f('Shape - Movement', .85), f('Ignite easily', .5), f('Amount', .5), f('Size', .5), f('Trails', .5), f('Gravity', .5), f('Colour (clip - gold)', .3), f('Rockets', 0), f('Image', .8)],
    init(s){ const a = W / H; s.lw = 192; s.lh = Math.max(4, Math.floor(192 / a)); s.gw = 48; s.gh = Math.max(2, Math.floor(48 / a + .5));
      s.luma = [target(s.lw, s.lh, 1), target(s.lw, s.lh, 1)]; s.scan = target(s.gw, s.gh, 0); s.cur = 0; s.t = 0;
      s.cool = new Float32Array(s.gw * s.gh); s.px = new Uint8Array(s.gw * s.gh * 4); s.shells = []; },
    free(s){ s.luma.forEach(x => x.free()); s.scan.free(); },
    frame(s, P, dt){ s.t += dt;
      pass('LPFireworks_LUMA_FS', s.luma[s.cur], [inTex], { InputTexture: 0, MaxUV: [1, 1] });
      pass('LPFireworks_SCAN_FS', s.scan, [inTex, s.luma[s.cur].t, s.luma[1 - s.cur].t], { InputTexture: 0, LumaNow: 1, LumaBefore: 2, MaxUV: [1, 1], Cell: [1 / s.gw, 1 / s.gh], Source: P[0], Sens: P[1] });
      gl.readPixels(0, 0, s.gw, s.gh, gl.RGBA, gl.UNSIGNED_BYTE, s.px); s.cur = 1 - s.cur;
      s.shells.forEach(x => x.t += dt); s.shells = s.shells.filter(x => x.t - x.launch <= 2.6);
      const rate = .15 + P[2] * P[2] * 6, px = s.px;
      for(let y = 0; y < s.gh; y++) for(let x = 0; x < s.gw; x++){ const i = y * s.gw + x; s.cool[i] = Math.max(0, s.cool[i] - dt); const e = px[i * 4 + 3] / 255;
        if(e < .08 || s.cool[i] > 0 || s.shells.length >= 32) continue; if(rnd() > e * e * rate * dt * 4) continue;
        let r = px[i*4]/255, g = px[i*4+1]/255, bb = px[i*4+2]/255, mx = Math.max(r, g, bb), mn = Math.min(r, g, bb);
        if(mx > .02){ r = mn + (r - mn) * 1.6; g = mn + (g - mn) * 1.6; bb = mn + (bb - mn) * 1.6; mx = Math.max(r, g, bb); r /= mx; g /= mx; bb /= mx; } else r = g = bb = 1;
        const k = P[6]; s.shells.push({ x: (x + rnd()) / s.gw, y: (y + rnd()) / s.gh, R: (.06 + P[3] * .3) * (.7 + .6 * rnd()), r: r + (1 - r) * k, g: g + (.72 - g) * k, b: bb + (.32 - bb) * k,
          seed: rnd() * 100, launch: P[7] > .02 ? .35 + P[7] * .6 : 0, t: 0 }); s.cool[i] = .35 + rnd() * .4; }
      const bv = new Float32Array(128), cvv = new Float32Array(128), lv = new Float32Array(32);
      s.shells.forEach((x, i) => { bv.set([x.x, x.y, x.t, x.R], i * 4); cvv.set([x.r, x.g, x.b, x.seed], i * 4); lv[i] = x.launch; });
      pass('LPFireworks_OUT_FS', null, [inTex], { InputTexture: 0, MaxUV: [1, 1], Aspect: W / H, Time: s.t % 1000, Trails: P[4], Gravity: P[5], Image: P[8], N: s.shells.length, B: bv, C: cvv, Lx: lv }); } },

  LPStrobe: { title: 'LP Strobe', clip: 'text', params: [o('Mode', 0, [['All', 0], ['Chase', 1], ['Bounce', 2], ['Random', 3], ['Centre out', 4], ['Fill up', 5]]), o('Rate', 1, RATE6),
      f('Columns (1-20)', 1), f('Flash', .9), f('Decay (short - long)', .35), f('Dark between', .7), o('Colour', 0, [['White', 0], ['Clip', 1], ['Gold', 2], ['Red', 3], ['Blue', 4]]), o('Wall layout', 0, WALL), f('Frequency (0 = beat, 1 = 20 Hz)', 0)],
    frame(s, P, dt){ let t = trig(P[1]); const hz = P[8] * 20, free = hz >= .1;
      if(free){ s.ph = (s.ph || 0) + dt * hz; s.since = (s.since || 0) + dt; if(s.ph >= 1){ const n = Math.floor(s.ph); s.ph -= n; s.hits = (s.hits || 0) + n; s.since = 0; } t = { hit: s.hits || 0, since: s.since, per: 1 / hz }; }
      pass('LPStrobe_FS', null, [inTex], { InputTexture: 0, MaxUV: [1, 1], Hit: t.hit % 100000, HitFrac: t.since / t.per, SecPerHit: t.per, Mode: P[0], N: P[7] ? 13 : columns(P[2]), Wall: P[7], Flash: P[3], Decay: P[4], Dark: P[5], Colour: P[6], Free: free ? 1 : 0 }); } },

  LPBeams: { title: 'LP Beams', clip: 'text', params: [o('Pattern', 1, [['Parallel', 0], ['Fan', 1], ['Wave', 2], ['Cross', 3], ['Scatter', 4], ['Still', 5]]), f('Lamps (1-20)', 1), f('Swing', .5),
      o('Speed', 4, [['4 bars', 16], ['2 bars', 8], ['1 bar', 4], ['1/2 bar', 2], ['1 beat', 1]]), f('Beam width', .35), f('Haze', .6), f('Pulse on beat', .3), f('Follow clip brightness', .5),
      f('Colour (clip - white)', .2), o('Lamps at', 0, [['Top', 0], ['Bottom', 1]]), f('Image', 0), o('Wall layout', 0, WALL)],
    frame(s, P){ const t = trig(1), per = P[3] || 4;
      pass('LPBeams_FS', null, [inTex], { InputTexture: 0, MaxUV: [1, 1], Aspect: W / H, Cycle: (t.beats / per) % 1000, BeatFrac: Math.min(1, t.since / t.per), Time: (performance.now() / 1000) % 1000,
        Pattern: P[0], N: P[11] ? 13 : columns(P[1]), Wall: P[11], Swing: P[2], Width: P[4], Haze: P[5], Pulse: P[6], Follow: P[7], Colour: P[8], FromBottom: P[9], Image: P[10] }); } },

  LPGlitch: { title: 'LP Column Glitch', clip: 'text', params: [o('Rate', 1, RATE6), f('Columns (1-20)', 1), f('Amount', .5), f('Decay (snap back - hold)', .3), f('Slip', .6), f('RGB split', .4), f('Freeze', .3), f('Smear', .3), f('Invert / drop out', .2), o('Wall layout', 0, WALL), f('Edge line', .5)],
    init(s){ s.held = target(W, H, 0); s.last = -1; }, free(s){ s.held.free(); },
    frame(s, P){ const t = trig(P[0]);
      if(t.hit !== s.last){ s.last = t.hit; pass('LPGlitch_COPY_FS', s.held, [inTex], { InputTexture: 0, MaxUV: [1, 1] }); }
      pass('LPGlitch_FS', null, [inTex, s.held.t], { InputTexture: 0, Held: 1, MaxUV: [1, 1], Hit: t.hit % 100000, Sec: t.since, N: P[9] ? 13 : columns(P[1]), Wall: P[9], Amount: P[2], Decay: P[3], Slip: P[4], Split: P[5], Freeze: P[6], Smear: P[7], Drop: P[8], Edge: P[10] }); } },

  LPMaskShapes: { title: 'LP Mask Shapes', source: true, params: [f('Shape', .5), o('Auto shape', 0, [['Off', 0], ['Next every hit', 1], ['Random every hit', 2], ['Next every bar', 3]]),
      o('Rate', 1, [['2 bars', .125], ['1 bar', .25], ['1/2 bar', .5], ['1 beat', 1], ['1/2 beat', 2], ['1/4 beat', 4]]), f('Travel (1-8 hits)', .3), f('Thickness', .2), f('Feather', .15), f('Angle', 0),
      o('Direction', 0, [['Out', 0], ['In', 1], ['Out & back', 2], ['Alternate', 3]]), o('Style', 0, [['Line', 0], ['Fill (wipe)', 1], ['Bands', 2]]), f('Ease (even - punchy)', .5), f('Fade out', .3),
      f('Columns (off - 20)', 0), f('Centre X', .5), f('Centre Y', .5), o('Background', 0, [['Black', 0], ['Transparent', 1]]), b('Invert', 0), o('Wall layout', 0, WALL), f('Fit the room', 0), o('Fit to', 0, [['Whole room', 0], ['Back wall', 1]])],
    init(s){ s.rings = []; s.now = 0; s.last = -1; s.n = 0; s.auto = 0; s.lastBar = -1; s.flip = 0; },
    frame(s, P, dt){ s.now += dt; const t = trig(P[2]), per = Math.max(.02, t.per);
      if(t.hit !== s.last){ s.last = t.hit; s.n++; const au = Math.round(P[1]);
        if(au === 1) s.auto += 1; else if(au === 2) s.auto = Math.floor(rnd() * 8); else if(au === 3){ const bar = Math.floor(t.beats / 4); if(bar !== s.lastBar){ s.lastBar = bar; s.auto += 1; } }
        s.rings.push({ t0: s.now - t.since, shape: au ? s.auto : -1, odd: s.n & 1 }); if(P[7] === 1 || (P[7] === 3 && !(s.n & 1))) s.flip ^= 1; if(s.rings.length > 24) s.rings.shift(); }
      const travel = 1 + P[3] * 7, base = P[0] * 7; s.rings = s.rings.filter(r => { const on = (s.now - r.t0) / (per * travel) <= 1; if(!on && (P[7] === 0 || (P[7] === 3 && r.odd))) s.flip ^= 1; return on; });
      const A = new Float32Array(24), S = new Float32Array(24), K = new Float32Array(24); let n = 0;
      for(const r of s.rings){ const a = (s.now - r.t0) / (per * travel); if(a < 0) continue; A[n] = a; S[n] = r.shape < 0 ? base : (Math.floor(base + .5) + r.shape) % 8; K[n] = r.odd; n++; }
      pass('LPMaskShapes_FS', null, [], { A, S, K, NR: n, Flip: s.flip, Aspect: W / H, Thick: .002 + P[4] * P[4] * .35, Feather: P[5] * P[5] * .35 + .0015, Angle: P[6] * Math.PI, Dir: P[7], Style: P[8], Ease: P[9], Fade: P[10],
        Cols: P[11] < .03 ? 0 : columns(P[11]), Centre: [P[12], P[13]], Bg: P[14], Invert: P[15], Wall: P[16], Fit: P[17], Wide: P[18] > .5 ? 360 / 216 : W / H }); } },

  LPWallChase: { title: 'LP Wall Chase', source: true, params: [f('How many on', .3),
      o('Pattern chase', 0, [['Random', 0], ['Chase left to right', 1], ['Mirror (outside in)', 2], ['Ping-pong', 3], ['All together', 4]]),
      o('Rate', 1, [['2 bars', .125], ['1 bar', .25], ['1/2 bar', .5], ['1 beat', 1], ['1/2 beat', 2], ['1/4 beat', 4]]), f('Fade (hard - soft)', .4), f('Edge feather', .15),
      o('Back wall', 2, [['Off', 0], ['One slice', 1], ['Five slices', 2]]), o('Cells', 0, [['Columns', 0], ['Squares (3 per column)', 1]]),
      o('Shape', 0, [['Full', 0], ['Circle', 1], ['Diamond', 2], ['Frame', 3], ['Cross', 4], ['Mix (changes every hit)', 5]]), o('Background', 0, [['Black', 0], ['Transparent', 1]]), f('Phase', 0), f('Sound opens', 0), f('Open on hit', 0)],
    init(s){ s.key = -1; s.segs = []; s.lvl = []; s.tgt = []; s.shp = []; s.last = -1; s.step = 0; },
    frame(s, P, dt){ const t = trig(P[2]), per = Math.max(.02, t.per);
      const back = Math.round(P[5]), sq = P[6] > .5 ? 1 : 0, key = back * 2 + sq;
      if(key !== s.key){ s.key = key; s.segs = []; const rows = sq ? 3 : 1;
        const col = (x0, x1) => { for(let r = 0; r < rows; r++) s.segs.push({ x0, y0: r / rows, x1, y1: (r + 1) / rows, cx: (x0 + x1) / 2 }); };
        for(let i = 0; i < 4; i++) col(.1 * i, .1 * i + .05);
        if(back === 1) col(.375, .625); else if(back === 2) for(let i = 0; i < 5; i++) col(.375 + .05 * i, .425 + .05 * i);
        for(let i = 0; i < 4; i++) col(.65 + .1 * i, .7 + .1 * i);
        s.lvl = s.segs.map(() => 0); s.ramp = s.segs.map(() => 0); s.tgt = s.segs.map(() => 0); s.next = s.segs.map(() => 0); s.wait = s.segs.map(() => 0); s.keep = s.segs.map(() => 1); s.more = s.segs.map(() => 0); s.dice = s.segs.map(() => 0); s.slot = []; s.shp = s.segs.map(() => 0);
        const near = (a, b) => Math.abs(a - b) < 1e-4, at = t => s.segs.findIndex(t);   // neighbours: left, right, below, above (-1 = open edge, -2 = no edge)
        s.nb = s.segs.map(g => [at(o => near(o.y0, g.y0) && near(o.x1, g.x0)), at(o => near(o.y0, g.y0) && near(o.x0, g.x1)), ...(sq ? [at(o => near(o.x0, g.x0) && near(o.y1, g.y0)), at(o => near(o.x0, g.x0) && near(o.y0, g.y1))] : [-2, -2])]); }
      const n = s.segs.length;
      if(t.hit !== s.last){ s.last = t.hit; s.step++; s.tgt = s.next.slice(); s.kick = 1; if(P[10] > 0 || P[11] > 0) s.dice = s.segs.map(() => rnd());
        const on = Math.max(1, Math.min(n, Math.round(P[0] * n))), mode = Math.round(P[1]);
        for(let i = 0; i < n; i++){ if(s.lvl[i] < .05) s.shp[i] = Math.floor(rnd() * 5) % 5; s.next[i] = s.wait[i] = 0; }
        const xs = [...new Set(s.segs.map(g => g.cx))], nc = xs.length, rows = n / nc, onCols = Math.max(1, Math.round(on / rows));
        const light = c => { const x = xs[((c % nc) + nc) % nc]; s.segs.forEach((g, i) => { if(g.cx === x) s.next[i] = 1; }); };
        if(mode !== 0) s.slot = [];
        if(mode === 0){ const idx = [...Array(n).keys()]; for(let i = n - 1; i > 0; i--){ const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; } for(let i = 0; i < on; i++) s.next[idx[i]] = 1;
          const now = Array(on).fill(-1), has = new Set(); s.slot.forEach((g, k) => { s.wait[g] = Math.min(k, on - 1) / on; if(k < on && s.next[g] > .5){ now[k] = g; has.add(g); } });
          for(let k = 0, j = 0; k < on; k++) if(now[k] < 0){ while(has.has(idx[j])) j++; now[k] = idx[j++]; s.wait[now[k]] = k / on; } s.slot = now; }
        else if(mode === 1) for(let c = 0; c < onCols; c++) light(s.step % nc + c);
        else if(mode === 2){ const half = Math.ceil(nc / 2), st = s.step % half; for(let c = 0; c < Math.ceil(onCols / 2); c++){ const a = (st + c) % half; light(a); light(nc - 1 - a); } }
        else if(mode === 3){ const span = Math.max(1, 2 * (nc - 1)), st = s.step % span, c0 = st < nc ? st : span - st; for(let c = 0; c < onCols; c++) light(Math.min(nc - 1, c0 + c)); }
        else for(let i = 0; i < n; i++) s.next[i] = (s.step & 1) || on >= n ? 1 : (i % Math.max(1, Math.floor(n / on)) === 0 ? 1 : 0);
        if(mode !== 0) for(let i = 0; i < n; i++){ const c = Math.floor(i / rows), r = i % rows;
          s.wait[i] = mode === 4 ? (c + r / rows) / nc : mode === 2 ? (r + (c > (nc - 1) / 2 ? .5 : 0)) / rows : rows > 1 ? r / rows : s.next[i] > .5 ? 0 : .75; } }
      // Sound opens: the music decides how many of the chosen pieces are on. Open on hit: more of them open on the hit
      s.kick = (s.kick || 0) * Math.exp(-dt / .35); s.bands = music(s.bands, 6, dt, .05, .45);
      { const open = 1 - P[10] * (1 - Math.min(1, .25 + .75 * Math.max(s.bands[0], s.bands[1]))), lit = s.next.filter(q => q > .5).length, sm = 1 - Math.exp(-dt / .06), c01 = v => Math.min(1, Math.max(0, v));
        for(let i = 0; i < n; i++){ let before = 0; for(let j = 0; j < n; j++) if((s.next[j] > .5) === (s.next[i] > .5) && (s.dice[j] < s.dice[i] || (s.dice[j] === s.dice[i] && j < i))) before++;
          if(P[10] <= 0) s.keep[i] = 1; else if(s.next[i] > .5) s.keep[i] += (c01(open * lit - before) - s.keep[i]) * sm; else if(s.lvl[i] < .01 && s.ramp[i] < .01) s.keep[i] = 0;
          s.more[i] = s.next[i] > .5 ? s.more[i] * (1 - sm) : s.more[i] + (c01(s.kick * P[11] * (n - lit) - before) - s.more[i]) * sm; } }
      const quart = Math.min(per * P[2], per) * .25;   // Offset: each piece waits its own part of the hit, on quarters of a beat
      for(let i = 0; i < n; i++) if(s.tgt[i] !== s.next[i] && t.since >= Math.min(Math.floor(s.wait[i] * P[9] * per / quart + .5) * quart, per - quart) - .002) s.tgt[i] = s.next[i];
      const tau = .004 + P[3] * P[3] * per * .9, k = 1 - Math.exp(-dt / tau), g0 = Math.min(1, Math.max(0, P[3] * 2 - 1)), soft = g0 * g0 * (3 - 2 * g0), up = dt / (per * (.6 + .37 * soft)), sm = Math.round(P[7]);
      const Rect = new Float32Array(48 * 4), Lv = new Float32Array(48), Sh = new Float32Array(48), Nb = new Float32Array(48 * 4);
      s.segs.forEach((g, i) => { s.lvl[i] += (s.tgt[i] - s.lvl[i]) * k; const q = s.ramp[i] = s.tgt[i] > s.ramp[i] ? Math.min(s.tgt[i], s.ramp[i] + up) : Math.max(s.tgt[i], s.ramp[i] - up);
        const l = (s.lvl[i] + (q * q * (3 - 2 * q) - s.lvl[i]) * soft) * s.keep[i]; Lv[i] = l + (1 - l) * s.more[i]; Sh[i] = sm < 5 ? sm : s.shp[i]; Rect.set([g.x0, g.y0, g.x1, g.y1], i * 4); });
      s.nb.forEach((e, i) => Nb.set(e, i * 4));
      pass('LPWallChase_FS', null, [], { Rect, Nb, Lv, Sh, N: n, Feather: P[4], Bg: P[8] }); } },

  LPAreaCopy: { title: 'LP Area Copy', clip: 'dj', params: [
      f('A: amount', 1), f('A: from X', .375), f('A: from Y', 0), f('A: from width', .25), f('A: from height', 1), f('A: to X', 0), f('A: to Y', 0), f('A: to width', 1), f('A: to height', 1),
      o('A: fit', 0, [['Stretch', 0], ['Fit inside', 1], ['Fill (crop)', 2]]),
      f('B: amount', 0), f('B: from X', 0), f('B: from Y', 0), f('B: from width', .5), f('B: from height', 1), f('B: to X', .5), f('B: to Y', 0), f('B: to width', .5), f('B: to height', 1),
      o('B: fit', 0, [['Stretch', 0], ['Fit inside', 1], ['Fill (crop)', 2]]), f('Edge feather', .1),
      o('Under the copy', 0, [["Fade from the area's own content", 0], ['Black', 1]])],
    init(){}, frame(s, P){ const m = v => Math.max(v, .002);
      pass('LPAreaCopy_FS', null, [inTex], { InputTexture: 0, MaxUV: [1, 1], Res: [W, H],
        Src: [P[1], P[2], m(P[3]), m(P[4]), P[11], P[12], m(P[13]), m(P[14])], Dst: [P[5], P[6], m(P[7]), m(P[8]), P[15], P[16], m(P[17]), m(P[18])],
        Amt: [P[0], P[10]], Fit: [P[9], P[19]], Feather: P[20] * P[20] * .2, Behind: P[21] }); } },

  LPWireRoom: { title: 'LP Wire Room', clip: 'dj', params: [f('Room depth', .45), f('Grid lines', .35), f('Depth spacing', .3), f('Line thickness', .2), f('Glow', .25), f('Depth fade', .5), f('Travel (back - stop - in)', .5), b('Travel on the beat', 0),
      f('Pulse amount', .8), o('Pulse mode', 0, [['Light up lines', 0], ['Reveal (only pulses)', 1], ['Flash cells', 2]]), o('Pulse rate', 1, [['2 bars', .125], ['1 bar', .25], ['1/2 bar', .5], ['1 beat', 1], ['1/2 beat', 2], ['1/4 beat', 4]]),
      f('Pulse travel (1-8 hits)', .3), o('Pulse direction', 0, [['Into the room', 0], ['Out of the room', 1], ['Alternate', 2]]), f('Pulse width', .25), b('Beam reveal', 0), f('Beam position', .5), f('Beam width', .25),
      f('Checkerboard', 0), f('Colour A', .38), f('Colour B', .8), f('Saturation', .8), b('Swap colours on hit', 0), f('Centre X', .5), f('Centre Y', .5),
      o('Blend', 0, [['Room only', 0], ['Add over clip', 1], ['Clip on the walls', 2], ['Clip in the lines', 3]]),
      o('Layout', 0, [['Whole screen', 0], ['Back wall + side columns', 1]]), f('Back wall: left edge', .35), f('Back wall: right edge', .65), f('Side columns: length', .35),
      b('Show the back wall', 1), b('Endless depth', 0), f('Clip amount', 1), o('Beam count', 0, [['One', 0], ['Two', 1]]),
      f('Line glide', 0), f('Glide length', .5), f('Glide speed', .4), f('Glide random (alike - random)', .7), f('Glide push on hit', .3)],
    init(s){ s.glide = s.push = s.shove = 0; s.pulses = []; s.now = 0; s.last = -1; s.n = 0; s.scroll = 0; },
    frame(s, P, dt){ s.now += dt; const t = trig(P[10]), per = Math.max(.02, t.per);
      if(t.hit !== s.last){ if(s.last >= 0) s.push = 1; s.last = t.hit; s.n++; s.pulses.push({ t0: s.now - t.since, odd: s.n & 1 }); if(s.pulses.length > 16) s.pulses.shift(); }
      const travel = 1 + P[11] * 7; s.pulses = s.pulses.filter(q => (s.now - q.t0) / (per * travel) <= 1.15);
      const A = new Float32Array(16), K = new Float32Array(16); let n = 0;
      for(const q of s.pulses){ const a = (s.now - q.t0) / (per * travel); if(a < 0) continue; A[n] = a; K[n] = q.odd; n++; }
      const sp = (P[6] - .5) * 2, spd = Math.abs(sp) < .04 ? 0 : sp;
      s.scroll = P[7] > .5 ? (t.beats * spd) % 1000 : (s.scroll + dt * spd * 1.5) % 1000;
      s.push *= Math.exp(-dt / .35); s.shove += (s.push - s.shove) * (1 - Math.exp(-dt / .06)); s.glide = (s.glide + dt * (P[35] * P[35] * .9 + s.shove * P[37] * .8)) % 1024;
      const sw = P[21] > .5 && (s.last & 1);
      pass('LPWireRoom_FS', null, [inTex], { InputTexture: 0, MaxUV: [1, 1], PA: A, PK: K, NP: n, Res: [W, H], Depth: .4 + P[0] * P[0] * 9, Grid: Math.floor(1 + P[1] * 23 + .001), Spacing: .08 + P[2] * .9,
        Thick: .35 + P[3] * 4.5 + Math.max(0, (P[3] - .8) / .2) ** 2 * 9, LineAmt: Math.min(1, P[3] / .2), Glow: P[4], Fog: P[5], Scroll: s.scroll, Pulse: P[8], PMode: P[9], PDir: P[12], PWidth: .03 + P[13] * .5, Beam: P[14], BeamPos: P[15], BeamW: .02 + P[16] * .6,
        Check: P[17], HueA: sw ? P[19] : P[18], HueB: sw ? P[18] : P[19], Sat: P[20], Centre: [P[22], P[23]], Blend: P[24],
        Layout: P[25], BackLR: [Math.min(P[26], P[27] - .02), Math.max(P[27], Math.min(P[26], P[27] - .02) + .02)], SideLen: .3 + P[28] * P[28] * 8, BackOn: P[29], Inf: P[30], ClipAmt: P[31], Beam2: P[32], GAmt: P[33], GLen: .08 + P[34] * P[34] * 1.6, GPhase: s.glide, GRnd: P[36] }); } },

  LPMotionMask: { title: 'LP Motion Mask', clip: 'dj', params: [f('Sensitivity', .55), f('Noise filter', .35), f('Grow', .35), f('Trail', .3), f('Softness', .35), f('Ignore light changes', .5),
      o('Show', 0, [['Moving parts', 0], ['Mask (set-up)', 1], ['Still parts', 2]]), o('Background', 0, [['Black', 0], ['Transparent', 1]])],
    init(s){ const hw = W / 2, hh = H / 2; s.acc = [target(hw, hh, 1), target(hw, hh, 1)]; s.prev = target(hw, hh, 1); s.cur = 0; s.fresh = true; },
    free(s){ s.acc.forEach(x => x.free()); s.prev.free(); },
    frame(s, P, dt){ const a = s.acc, trail = .03 + P[3] * P[3] * 4;
      if(!s.fresh){ pass('LPMotionMask_MOT_FS', a[1 - s.cur], [inTex, s.prev.t, a[s.cur].t], { InputTexture: 0, PrevTex: 1, AccTex: 2, MaxUV: [1, 1], Texel: [1 / a[0].w, 1 / a[0].h],
        Sens: P[0], Noise: P[1], Grow: P[2], Light: P[5], Keep: Math.exp(-Math.min(dt, .1) / trail) }); s.cur = 1 - s.cur; }
      s.fresh = false;
      pass('LPMotionMask_COPY_FS', s.prev, [inTex], { InputTexture: 0, MaxUV: [1, 1] });
      pass('LPMotionMask_OUT_FS', null, [inTex, a[s.cur].t], { InputTexture: 0, AccTex: 1, MaxUV: [1, 1], Texel: [1 / a[0].w, 1 / a[0].h], Soft: P[4], Show: P[6], Bg: P[7] }); } },

  LPArcWall: { title: 'LP Arc Wall', clip: 'blobs', params: [f('Size (circles high)', .35), o('Layout', 0, [['Circles', 0], ['Offset rows', 1], ['Waves', 2], ['Rings', 3]]), o('Arcs per circle', 4, [['3', 3], ['4', 4], ['6', 6]]),
      f('Gap', .3), f('Thickness', .45), f('Threshold', .12), f('Contrast (soft - on/off)', .45), o('Colour', 0, [['From the clip', 0], ['Tint', 1]]), f('Tint hue', .62), f('Saturation', .75), f('White core', .6),
      f('Wall glow', .6), f('Glow size', .35), f('Wall detail', .5), f('Angle', .5), f('Circle size (apart - overlapping)', .55), f('Image', 0)],
    init(s){ s.small = null; }, free(s){ s.small && s.small.free(); },
    frame(s, P){ const cells = Math.floor(4 + P[0] * P[0] * 36), asp = W / H, sw = Math.max(8, cells * 6), shh = Math.max(8, cells * 6 / asp);
      if(!s.small || s.small.w !== Math.round(sw) || s.small.h !== Math.round(shh)){ s.small && s.small.free(); s.small = target(sw, shh, 0); }
      pass('LPArcWall_DOWN_FS', s.small, [inTex], { InputTexture: 0, MaxUV: [1, 1], Step: [1 / s.small.w, 1 / s.small.h] });
      pass('LPArcWall_FS', null, [s.small.t, inTex], { Small: 0, InputTexture: 1, MaxUV: [1, 1], Image: P[16], Res: [W, H], Cells: cells, Layout: P[1], Arcs: P[2] > 2 ? P[2] : 4, Gap: .02 + P[3] * .45, Thick: .012 + P[4] * P[4] * .12,
        Thresh: P[5], Contrast: P[6], ColMode: P[7], Hue: P[8], Sat: P[9], Core: P[10], Glow: P[11], GlowSize: .05 + P[12] * .45, Wall: P[13], Angle: (P[14] - .5) * Math.PI, R: .3 + P[15] * .5 }); } },

  LPArcTurn: { title: 'LP Arc Turn', clip: 'blobs', params: [f('Arcs high (3-48)', .5), f('Arc length', .45), f('Arc size', .55), f('Thickness', .4), o('Lit edge', 0, [['Outer', 0], ['Inner', 1], ['Both', 2]]),
      o('Turn by', 0, [['Clip edges (outlines)', 0], ['Clip brightness', 1], ['Spin', 2], ['Ripple', 3], ['Flip on hit', 4]]), f('Turn speed', .45), f('Light from clip (always - clip)', 1), f('Threshold', .15),
      o('Colour', 1, [['From the clip', 0], ['Tint', 1]]), f('Tint hue', .62), f('Saturation', .8), f('White core', .6), f('Wall glow', .6), f('Wall detail', .5),
      o('Beat rate', .25, [['2 bars', .125], ['1 bar', .25], ['1/2 bar', .5], ['1 beat', 1], ['1/2 beat', 2]]),
      o('Light by', 1, [['Clip brightness', 0], ['Clip edges (outlines only)', 1], ['Always on', 2]]), f('Edge threshold', .25), f('Image', 0)],
    init(s){ s.small = null; s.state = null; s.cur = 0; }, free(s){ s.small && s.small.free(); s.state && s.state.forEach(x => x.free()); },
    frame(s, P, dt){ const t = trig(P[15] || 1), asp = W / H, rows = Math.floor(3 + P[0] * P[0] * 45), cols = Math.floor(rows * asp + .5);
      if(!s.small || s.small.w !== cols * 8 || s.small.h !== rows * 8){ s.small && s.small.free(); s.small = target(cols * 8, rows * 8, 0); }
      let fresh = false; if(!s.state || s.state[0].w !== cols || s.state[0].h !== rows){ s.state && s.state.forEach(x => x.free()); s.state = [target(cols, rows, 1), target(cols, rows, 1)]; fresh = true; }
      pass('LPArcTurn_DOWN_FS', s.small, [inTex], { InputTexture: 0, MaxUV: [1, 1], Step: [1 / s.small.w, 1 / s.small.h] });
      const d = Math.min(dt, .1);
      pass('LPArcTurn_STATE_FS', s.state[1 - s.cur], [s.small.t, s.state[s.cur].t], { Small: 0, State: 1, Grid: [cols, rows], Mode: P[5],
        Ease: fresh ? 1 : 1 - Math.exp(-d * (.6 + P[6] * P[6] * 14)), LightEase: fresh ? 1 : 1 - Math.exp(-d * 12), Beats: (t.beats * (P[15] || 1)) % 4096, Hit: t.hit, Light: P[7], Thresh: P[8], LightBy: P[16], EdgeMin: .01 + P[17] * .3 });
      s.cur = 1 - s.cur;
      pass('LPArcTurn_FS', null, [s.small.t, s.state[s.cur].t, inTex], { Small: 0, State: 1, InputTexture: 2, MaxUV: [1, 1], Image: P[18], Res: [W, H], Grid: [cols, rows], Len: .11 + P[1] * .39, Rad: .28 + P[2] * .4, Thick: .02 + P[3] * P[3] * .16,
        Edge: P[4], ColMode: P[9], Hue: P[10], Sat: P[11], Core: P[12], Glow: P[13], Wall: P[14] }); } },

  LPStrings: { title: 'LP Strings', source: true, params: [o('Form', 1, [['Silk', 0], ['Mountains', 1], ['Waves', 2], ['Bundle', 3], ['Diamonds', 4], ['Rings', 5]]), f('Strings (1-64)', .72), f('Thickness', .12), f('Wave height', .75), f('Spread', .5), f('Glow', .15),
      f('Colour A', 0), f('Colour B', 0), f('Saturation', 0), f('White core', 1), f('Speed', .6), f('Music', .8), f('Beat wave', 0), f('Travelling light', 0), f('Brightness', .7), o('Rate', .25, RATES), o('Background', 0, [['Black', 0], ['Transparent', 1]]), f('Echo', .45), f('Middle focus', .9), f('Kick sensitivity', .5), o('Music (only on this page)', 1, [['Loud', 1], ['Soft', .4], ['Silent', 0]]), f('Variation', 0)],
    init(s){ s.pos = new Float32Array(96); s.vel = new Float32Array(96); s.hist = new Float32Array(112 * 160); s.hill = [0, 1, 2, 3].map(() => ({ x: 0, w: .1, to: 0, a: 0 })); s.was = new Float32Array(96); s.flux = 0; s.sinceStab = s.sinceKick = 10; s.low = .5; s.treble = .3; s.calm = 0; s.lastX = 0; s.kh = s.sh = 0; s.loud = 0; s.clock = 0; s.head = 0; s.acc = 0; s.time = 0; s.age = new Float32Array(6).fill(100); s.next = 0; s.last = null; s.cnt = -1; s.high = target(W, 64, 2);
      s.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, s.tex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT); },
    free(s){ s.high.free(); gl.deleteTexture(s.tex); },
    frame(s, P, dt){ const t = trig(P[15]), sp = P[10] * 2 - 1, way = Math.abs(sp) < .02 ? 0 : sp * Math.abs(sp) * 6.1, run = .22 + 1.1 * Math.sqrt(Math.abs(way) / 3.06), STEP = .025;
      s.bands = music(s.bands, 96, dt, .02, .22); s.loud += (P[20] - s.loud) * (1 - Math.exp(-dt / .3)); s.clock = (s.clock + dt) % 4096; s.time = (s.time + dt * way) % (Math.PI * 20);
      heard(s, dt, t.hit !== s.last && s.last !== null && P[20] > 0, P[18]);
      const sub = Math.max(1, Math.ceil(dt / .004)), h = dt / sub, w = Math.PI * 2 * 4.2;      // every band pulls a spring
      for(let i = 0; i < 96; i++) for(let k = 0; k < sub; k++){ s.vel[i] += (w * w * (s.bands[i] - s.pos[i]) - 2 * .48 * w * s.vel[i]) * h; s.pos[i] = Math.min(1.35, Math.max(-.12, s.pos[i] + s.vel[i] * h)); }
      for(s.acc += dt; s.acc >= STEP; s.acc -= STEP){ s.head = (s.head + 1) % 160; s.hist.set(s.pos, s.head * 112); s.hist.set([s.pos[95], ...s.hill.flatMap(q => [q.x, q.w, q.a]), s.low, s.treble, s.calm], s.head * 112 + 96); }
      for(let i = 0; i < 6; i++) s.age[i] += dt * run; if(t.hit !== s.last){ if(s.last !== null){ s.age[s.next] = 0; s.next = (s.next + 1) % 6; } s.last = t.hit; }
      const want = 1 + P[1] * P[1] * 63; s.cnt = s.cnt < 0 ? want : s.cnt + (want - s.cnt) * (1 - Math.exp(-dt / .15));
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, s.tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, 112, 160, 0, gl.RED, gl.FLOAT, s.hist);
      const u = { Hist: 0, High: 1, Loud: s.loud, Clock: s.clock, Now: s.head - 1 + s.acc / STEP, Echo: P[17] * P[17] * 3.6 / STEP, Res: [W, H], Form: P[0], Cnt: s.cnt, Thick: .55 + P[2] * P[2] * 11, WaveH: P[3], Spread: P[4], Glow: P[5], HueA: P[6], HueB: P[7], Sat: P[8], Core: P[9],
        T: s.time, Music: P[11], Beat: P[12], Light: P[13], Bright: P[14] * 1.4, Bg: P[16], Age: s.age, Focus: P[18], Need: .85 - .6 * P[19], Vary: P[21] };
      if(P[0] < 4){ gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); pass('LPStrings_HFS', s.high, [s.tex], u); }
      pass('LPStrings_FS', null, [s.tex, s.high.t], u); } },

  LPRoomEQ: { title: 'LP Room EQ', source: true, params: [f('Opacity', 1), o('Bars per module', 3, [['1', 1], ['2', 2], ['3', 3], ['4', 4], ['6', 6], ['8', 8]]), o('Order', 0, [['Bass in the middle', 0], ['Bass at the ends', 1], ['Left to right', 2]]),
      o('Look', 3, [['Soft bars', 0], ['Frames', 1], ['Blocks', 2], ['Thin steps', 3], ['Tops only', 4], ['Diamonds', 5], ['One line', 6]]), o('Grow from', 1, [['Floor', 0], ['Middle', 1], ['Ceiling', 2]]), f('Height', .95), f('Fall (quick - slow)', .32), f('Peaks', .5), f('Breathe', .2),
      f('Colour bass', 0), f('Colour treble', .98), f('Saturation', .95), o('Colour by', 0, [['Frequency', 0], ['Height', 1]]), f('Line thickness', .2), f('Glow', .35), f('Gap', .3), f('Steps', .5), f('Brightness', .7), o('Background', 0, [['Black', 0], ['Transparent', 1]]), f('Silence wait', .3), f('Silence fade', .4), o('Music (only on this page)', 1, [['Playing', 1], ['Silent', 0]])],
    init(s){ s.t = 0; s.quiet = 0; s.lit = 1; s.nb = -1; s.peak = new Float32Array(104); s.hold = new Float32Array(104); },
    frame(s, P, dt){ s.t += dt; const nb = P[1], M = 13 * nb, want = P[2] === 2 ? M : (M + 1) >> 1; s.bands = music(s.bands, want, dt, .02 + P[6] * .06, .08 + P[6] * P[6] * 1.8);
      if(!P[21]) s.bands = s.bands.map(() => 0);
      s.quiet = P[21] ? 0 : s.quiet + dt; s.lit = P[19] < .01 || s.quiet <= P[19] * 5 ? Math.min(1, s.lit + dt / .15) : Math.max(0, s.lit - dt / (.1 + P[20] * P[20] * 8));
      const D = new Float32Array(104 * 4);
      for(let i = 0; i < M; i++){ const last = want - 1, h = Math.floor(Math.abs(2 * i - (M - 1)) / 2), k = P[2] === 2 ? i : P[2] === 0 ? h : last - h, F = last > 0 ? k / last : 0;
        const br = P[8] * .5 * (.5 + .3 * Math.sin(s.t * .5 + F * 5) + .2 * Math.sin(s.t * .31 - F * 9)), L = Math.min(1, Math.max(s.bands[k], br) * P[5]);
        if(nb !== s.nb) s.peak[i] = L; s.hold[i] = L >= s.peak[i] ? .35 : s.hold[i] - dt; s.peak[i] = L >= s.peak[i] ? L : s.hold[i] > 0 ? s.peak[i] : Math.max(L, s.peak[i] - dt * .35); D.set([L, s.peak[i], F, 0], i * 4); }
      s.nb = nb;
      pass('LPRoomEQ_FS', null, [], { D, Nb: nb, Look: P[3], Grow: P[4], Res: [W, H], Peaks: P[7], HueA: P[9], HueB: P[10], Sat: P[11], ColBy: P[12], Thick: .6 + P[13] * P[13] * 7, Glow: P[14], Gap: P[15], Steps: Math.floor(4 + P[16] * 32 + .5), Bright: P[17] * 1.4, Bg: P[18], Op: P[0] * s.lit * s.lit * (3 - 2 * s.lit) }); } },

  LPLineDraw: { title: 'LP Line Draw', clip: 'blobs', params: [f('Lines (4-60)', .32), f('Lift', .5), f('Thickness', .15), f('Glow', .35), f('Resting lines', .3), f('Calm', .3), f('Threshold', .05), o('Colour', 0, [['From the clip', 0], ['Tint', 1]]), f('Tint hue', .08), f('Saturation', .9), f('White core', .2),
      o('Direction', 0, [['Lying lines', 0], ['Standing lines', 1]]), b('Hide behind', 1), f('Brightness', .7), f('Image', 0)],
    init(s){ s.soft = [target(W / 4, H / 4, 1), target(W / 4, H / 4, 1)]; s.cur = 0; s.fresh = true; }, free(s){ s.soft.forEach(x => x.free()); },
    frame(s, P, dt){ const to = 1 - s.cur, a = s.soft, c = P[5];
      pass('LPLineDraw_DOWN_FS', a[to], [inTex, a[s.cur].t], { InputTexture: 0, Before: 1, MaxUV: [1, 1], Step: [1 / a[0].w, 1 / a[0].h], K: s.fresh || c <= 0 ? 1 : 1 - Math.exp(-dt / (.01 + c * c * 1.5)) }); s.cur = to; s.fresh = false;
      pass('LPLineDraw_FS', null, [a[to].t, inTex], { Soft: 0, InputTexture: 1, MaxUV: [1, 1], Res: [W, H], Lines: Math.floor(4 + P[0] * 56 + .5), Lift: P[1] * P[1] * .45, Thick: .55 + P[2] * P[2] * 7, Glow: P[3], Rest: P[4] * P[4], Thresh: P[6] * .8,
        ColMode: P[7], Hue: P[8], Sat: P[9], Core: P[10], Dir: P[11], Hide: P[12], Bright: P[13] * 1.4, Image: P[14] }); } },

  LPGrunge: { title: 'LP Grunge', clip: 'text', params: [f('Amount', .7), f('Grain', .5), f('Grain size', .15), f('Worn', .32), f('Worn size', .4), f('Scratches', .4), f('Rough edges', .4), f('Smear', .25), f('Shake', .15), f('Contrast', .3), f('Bleach', .2), f('Movement', .5), f('On hit', .3), o('Rate', 1, RATES), f('Brightness', .5)],
    init(s){ s.t = 0; s.kick = 0; s.last = null; },
    frame(s, P, dt){ const t = trig(P[13]); if(t.hit !== s.last){ if(s.last !== null) s.kick = 1; s.last = t.hit; } s.kick *= Math.exp(-dt / .25); s.t = (s.t + dt * P[11] * P[11] * 24) % 4096;
      pass('LPGrunge_FS', null, [inTex], { InputTexture: 0, MaxUV: [1, 1], Res: [W, H], T: s.t, A: Math.min(1.5, P[0] * (1 + s.kick * P[12] * 1.2)), Grain: P[1], GSize: 1 + P[2] * 5, Worn: P[3], WSize: 14 + P[4] * P[4] * 220, Scratch: P[5], Rough: P[6], Smear: P[7], Shake: P[8], Contrast: P[9], Bleach: P[10], Bright: P[14] * 2 }); } },
  LPRoomMask: { title: 'LP Room Mask', clip: 'text', params: [f('Amount', 1), o('Mask', 0, ['Middle out', 'From the sides', 'Left to right', 'Floor up', 'Ceiling down', 'Every other module', 'Random modules', 'Random squares', 'Diamonds', 'Wide frame', 'Slanted bars', 'Clouds'].map((n, i) => [n, i])), f('Size', .5), f('Softness', .35), f('Move', .5),
      f('Sound opens', 0), f('Open on hit', 0), f('Step on hit', 0), b('Whole modules', 0), b('Invert', 0), o('Rate', 1, RATES), f('Phase', 0), b('Exact number', 0)],
    init(s){ const z = () => Array(13).fill(0); s.kick = z(); s.want = z(); s.pos = z(); s.due = z(); s.last = null; },
    frame(s, P, dt){ const t = trig(P[10]), hit = i => { s.kick[i] = 1; s.want[i] += P[7]; s.due[i] = 0; }, out = P[11], beat = Math.min(60 / tempo.bpm, t.per), T = [], O = [];
      if(t.hit !== s.last){ for(let i = 0; i < 13; i++){ if(s.due[i]) hit(i); s.due[i] = s.last !== null ? 1 : 0; } s.last = t.hit; }
      s.bands = music(s.bands, 6, dt, .05, .45); const level = Math.min(1, .25 + .75 * Math.max(s.bands[0], s.bands[1])), mv = P[4] * 2 - 1, run = Math.abs(mv) < .02 ? 0 : dt * mv * Math.abs(mv) * 1.6, pieces = P[12] < .5 ? 0 : P[1] === 6 ? 13 : P[1] === 7 ? 39 : 0, open = (pieces ? Math.round(P[2] * pieces) / pieces : P[2]) * (1 - P[5] * (1 - level));
      for(let i = 0; i < 13; i++){ if(s.due[i] && t.since >= Math.min(Math.floor(i * 7 % 13 / 13 * out * 4 + .5) * beat / 4, t.per - beat / 4) - .002) hit(i); s.kick[i] *= Math.exp(-dt / .35);
        s.want[i] += run; s.pos[i] += (s.want[i] - s.pos[i]) * (1 - Math.exp(-dt / .12)); T[i] = s.pos[i] + out * 2 * (i * 5 % 13 - 6) / 13; O[i] = open + (1 - open) * s.kick[i] * P[6]; }
      pass('LPRoomMask_FS', null, [inTex], { InputTexture: 0, MaxUV: [1, 1], Res: [W, H], Mask: P[1], Os: O, Ts: T, Out: out, Soft: .004 + P[3] * P[3] * .6, Whole: P[8], Invert: P[9], Amount: P[0], Exact: pieces }); } },

  // here the picture on the page is the strip, and the clip is fitted to the back wall (in Resolume both can be chosen)
  LPGlideOut: { title: 'LP Glide Out', clip: 'dj', params: [f('Amount', 1), o('Sides', 0, [['Glide out', 0], ['Mirrored copies', 1]]), o('Back wall', 1, [['As it is', 0], ['Whole picture', 1], ['Fill (crop)', 2]]), f('Speed', .35), f('Edge depth', .3), f('Softness', .4), f('Fade out', .5), f('Side brightness', .65), f('Push on hit', 0),
      o('Rate', 1, RATES), o('Strip', 1, [['Auto', 0], ['Whole picture', 1], ['Middle of 1920 x 1200', 2]]), f('Back wall left', .375), f('Back wall right', .625)],
    init(s){ s.head = 0; s.kick = 0; s.last = null; s.cur = 0; s.fresh = true; s.rows = 0; }, free(s){ if(s.ring) [s.ring, ...s.edge].forEach(x => x.free()); },
    frame(s, P, dt){ const t = trig(P[9]), N = 1024, SIDE = 900; if(t.hit !== s.last){ if(s.last !== null) s.kick = 1; s.last = t.hit; } s.kick *= Math.exp(-dt / .3);
      const S = (P[10] === 0 ? W / H > 3 : P[10] === 1) ? [0, 0, 1, 1] : [.125, .41, .75, .18], wl = Math.min(P[11], P[12]), wr = Math.max(P[11], P[12], wl + .001), R = [S[0] + wl * S[2], S[1], (wr - wl) * S[2], S[3]];
      if(P[2]){ const wall = R[2] * W / (R[3] * H), pic = W / H, fw = P[2] === 2 && pic > wall ? wall / pic : 1, fh = P[2] === 2 && pic <= wall ? pic / wall : 1; R.splice(0, 4, .5 - fw / 2, .5 - fh / 2, fw, fh); }
      const rows = Math.max(32, Math.min(1080, Math.round(S[3] * H))); if(rows !== s.rows){ if(s.ring) [s.ring, ...s.edge].forEach(x => x.free()); s.ring = target(N, rows * 2); s.edge = [target(1, rows * 2, 1), target(1, rows * 2, 1)]; s.rows = rows; s.fresh = true; }
      const step = Math.max(1e-6, Math.min(200, 600 * P[3] * P[3] * (1 + s.kick * P[8] * 5) / 540 * SIDE * dt)), was = s.edge[s.cur], now = s.edge[s.cur = 1 - s.cur];
      pass('LPGlideOut_EDGE_FS', now, [inTex, was.t], { InputTexture: 0, Before: 1, MaxUV: [1, 1], Src: R, Depth: .006 + P[4] * P[4] * .49, K: s.fresh ? 1 : 1 - Math.exp(-step / (.05 + P[5] * P[5] * 40)) }); s.fresh = false;
      const old = s.head; s.head += step; let a = Math.floor(old) + 1; const z = Math.floor(s.head);
      while(a <= z){ const x = a % N, n = Math.min(z - a + 1, N - x); pass('LPGlideOut_RING_FS', { f: s.ring.f, x, w: n, h: rows * 2 }, [was.t, now.t], { Was: 0, Now: 1, From: (a - .5 - old) / step, To: (a + n - .5 - old) / step }); a += n; }
      if(s.head > N * 4096) s.head -= N * 4095;
      pass('LPGlideOut_OUT_FS', null, [inTex, s.ring.t], { InputTexture: 0, Ring: 1, MaxUV: [1, 1], Wall: [wl, wr], Src: R, Strip: S, Amount: P[0], Mirror: P[1], Head: s.head % N + N, Long: SIDE, Cols: N, Rows: rows, Fade: P[6], Bright: P[7] * 1.6 }); } },

  // here the picture on the page is the strip
  LPScreenOff: { title: 'LP Screen Off', clip: 'dj', params: [f('Left off', 1), f('Back wall off', 0), f('Right off', 0), f('All off', 0), f('Fade out', .2), f('Fade in', .35), o('Strip', 1, [['Auto', 0], ['Whole picture', 1], ['Middle of 1920 x 1200', 2], ['Bottom of 1920 x 1416', 3]]), f('Back wall left', .375), f('Back wall right', .625), f('Strength', 1)],
    init(s){ s.now = null; },
    frame(s, P, dt){ const to = [P[0], P[1], P[2], 1 - (1 - P[3]) * (P[9] ?? 1)]; s.now = s.now || [0, 0, 0, 0];
      s.now = s.now.map((n, i) => { const k = P[to[i] > n ? 4 : 5], sec = 2 * k * k, st = sec < .001 ? 1 : dt / sec; return to[i] > n ? Math.min(to[i], n + st) : Math.max(to[i], n - st); });
      pass('LPScreenOff_FS', null, [inTex], { InputTexture: 0, MaxUV: [1, 1], Wall: [Math.min(P[7], P[8]), Math.max(P[7], P[8])], Strip: (P[6] === 0 ? W / H > 3 : P[6] === 1) ? [0, 0, 1, 1] : P[6] === 3 ? [.125, 0, .75, 216 / 1416] : [.125, .41, .75, .18], Only: P[6] === 3 ? 1 : 0, Off: s.now.map(n => n * n * (3 - 2 * n)) }); } },
};

// ── UI ──
const ORDER = ['LPFire2', 'LPFire', 'LPFireworks', 'LPStrobe', 'LPBeams', 'LPGlitch', 'LPMaskShapes', 'LPWallChase', 'LPWireRoom', 'LPMotionMask', 'LPArcWall', 'LPArcTurn', 'LPAreaCopy', 'LPStrings', 'LPRoomEQ', 'LPLineDraw', 'LPGrunge', 'LPRoomMask', 'LPGlideOut', 'LPScreenOff'];
let cur = null, state = {}, vals = [], bypass = false;
function pick(id){
  if(cur && PLUGINS[cur].free) PLUGINS[cur].free(state);
  cur = id; state = {}; const pl = PLUGINS[id];
  vals = pl.params.map(p => p.def);
  try { if(pl.init) pl.init(state); } catch(e){ showErr(e); }
  document.querySelectorAll('#plugins button').forEach(b => b.classList.toggle('on', b.dataset.id === id));
  if(pl.clip && !['cam', 'file'].includes(source)) setSource(pl.clip, true);
  renderParams(); try { history.replaceState(null, '', '#' + id); } catch(_){}
}
function renderParams(){
  const pl = PLUGINS[cur], box = $('#params');
  box.innerHTML = pl.params.map((p, i) => {
    if(p.kind === 'o') return `<label class="pr"><span>${p.name}</span><select data-i="${i}">${p.opts.map(([l, v]) => `<option value="${v}"${v === vals[i] ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
    if(p.kind === 'b') return `<label class="pr"><span>${p.name}</span><input type="checkbox" data-i="${i}"${vals[i] > .5 ? ' checked' : ''}></label>`;
    return `<label class="pr"><span>${p.name}</span><input type="range" min="0" max="1000" value="${Math.round(vals[i] * 1000)}" data-i="${i}"><b>${Math.round(vals[i] * 100)}</b></label>`;
  }).join('') + `<button class="rst" id="reset">Reset to default</button>`;
  $('#ptitle').textContent = pl.title + (pl.source ? ' (source: makes its own picture)' : '');
}
$('#params').addEventListener('input', e => { const el = e.target, i = +el.dataset.i; if(isNaN(i)) return;
  if(el.type === 'range'){ vals[i] = +el.value / 1000; el.nextElementSibling.textContent = Math.round(vals[i] * 100); }
  else if(el.type === 'checkbox') vals[i] = el.checked ? 1 : 0; else vals[i] = +el.value; });
$('#params').addEventListener('change', e => { const el = e.target, i = +el.dataset.i; if(el.tagName === 'SELECT') vals[i] = +el.value; if(el.type === 'checkbox') vals[i] = el.checked ? 1 : 0; });
$('#params').addEventListener('click', e => { if(e.target.id === 'reset'){ vals = PLUGINS[cur].params.map(p => p.def); renderParams(); } });
$('#plugins').innerHTML = ORDER.map(id => `<button data-id="${id}">${PLUGINS[id].title.replace('LP ', '')}</button>`).join('');
$('#plugins').addEventListener('click', e => { const b = e.target.closest('button'); if(b) pick(b.dataset.id); });

// sources
async function setSource(s, quiet){
  if(video && source === 'cam' && s !== 'cam'){ video.srcObject && video.srcObject.getTracks().forEach(t => t.stop()); }
  if(s === 'cam'){
    try { const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      video = document.createElement('video'); video.playsInline = true; video.muted = true; video.srcObject = st; await video.play(); }
    catch(e){ toast('Could not open the camera: ' + (e.message || e)); return; }
  }
  if(s === 'lp'){ toast('Loading Lightpad…'); if(!(await lpLoad())) return; }
  source = s; $('#lpopts').hidden = s !== 'lp';
  document.querySelectorAll('#sources button').forEach(b => b.classList.toggle('on', b.dataset.s === s));
  if(!quiet && s !== 'file') toast({ dj: 'Test clip: DJ on stage', blobs: 'Test clip: light blobs', text: 'Test clip: text and colours', lines: 'Test pattern: lines on the beat', lp: 'Lightpad visuals', cam: 'Camera' }[s]);
}
$('#sources').addEventListener('click', e => { const b = e.target.closest('button'); if(!b) return; if(b.dataset.s === 'file') $('#file').click(); else setSource(b.dataset.s); });
$('#file').addEventListener('change', e => { const fl = e.target.files[0]; if(!fl) return;
  video = document.createElement('video'); video.playsInline = true; video.muted = true; video.loop = true; video.src = URL.createObjectURL(fl); video.play(); setSource('file'); });

$('#lpfx').addEventListener('change', e => { LP.fx = e.target.value; });
$('#lppal').addEventListener('change', e => { LP.pal = +e.target.value; });
// tempo
const taps = [];
$('#tap').addEventListener('click', () => { const t = performance.now() / 1000; if(taps.length && t - taps[taps.length - 1] > 2) taps.length = 0; taps.push(t); if(taps.length > 6) taps.shift();
  if(taps.length >= 2){ const d = (taps[taps.length - 1] - taps[0]) / (taps.length - 1); setBpm(60 / d, t); } else tempo.origin = t; });
function setBpm(v, originAt){ tempo.bpm = Math.max(40, Math.min(220, v)); if(originAt) tempo.origin = originAt; $('#bpm').value = tempo.bpm.toFixed(1); }
$('#bpm').addEventListener('change', e => setBpm(+e.target.value || 128));
$('#sync').addEventListener('click', () => { tempo.origin = performance.now() / 1000; });
$('#bypass').addEventListener('pointerdown', () => { bypass = true; $('#bypass').classList.add('on'); });
['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => $('#bypass').addEventListener(ev, () => { bypass = false; $('#bypass').classList.remove('on'); }));
$('#full').addEventListener('click', () => { const el = $('#stage'); (el.requestFullscreen || el.webkitRequestFullscreen || (() => {})).call(el); });

function toast(m){ const t = $('#msg'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2200); }
function showErr(e){ console.error(e); $('#msg').textContent = 'Error: ' + (e.message || e).slice(0, 300); $('#msg').classList.add('show'); }

// ── scenes: save a set-up in this browser, and share one as a link ──
const SKEY = 'lightpad.try.scenes';
const loadScenes = () => { try { return JSON.parse(localStorage.getItem(SKEY) || '[]'); } catch(_){ return []; } };
const saveScenes = a => { try { localStorage.setItem(SKEY, JSON.stringify(a)); } catch(_){ toast('Could not save in this browser'); } };
const snapshot = name => ({ name, plugin: cur, source: ['cam', 'file'].includes(source) ? 'dj' : source, bpm: +tempo.bpm.toFixed(2), vals: vals.map(v => +(+v).toFixed(4)), lpfx: LP.fx, lppal: LP.pal });
function applyScene(sc){
  if(!PLUGINS[sc.plugin]) return; pick(sc.plugin);
  const pl = PLUGINS[sc.plugin]; if(Array.isArray(sc.vals)) vals = pl.params.map((p, i) => sc.vals[i] ?? p.def);
  if(sc.lpfx) LP.fx = sc.lpfx; if(sc.lppal != null) LP.pal = +sc.lppal;
  renderParams(); if(sc.source) setSource(sc.source, true).then(() => { if(source === 'lp'){ $('#lpfx').value = LP.fx; $('#lppal').value = LP.pal; } }); if(sc.bpm) setBpm(sc.bpm);
}
function renderScenes(){
  const a = loadScenes();
  $('#scenes').innerHTML = a.map((sc, i) => `<span class="sc"><button data-load="${i}">${sc.name.replace(/[<>&]/g, '')}</button><button class="x" data-del="${i}" title="Delete">✕</button></span>`).join('')
    || '<span style="color:var(--dim);font-size:14px">No saved scenes yet. Set up something cool and press Save scene.</span>';
}
$('#save').addEventListener('click', () => { const n = (prompt('Name of the scene:', PLUGINS[cur].title.replace('LP ', '') + ' ' + (loadScenes().length + 1)) || '').trim(); if(!n) return;
  const a = loadScenes(); a.push(snapshot(n.slice(0, 40))); saveScenes(a); renderScenes(); toast('Saved: ' + n); });
$('#scenes').addEventListener('click', e => { const b = e.target.closest('button'); if(!b) return; const a = loadScenes();
  if(b.dataset.load){ const sc = a[+b.dataset.load]; if(sc){ applyScene(sc); toast(sc.name); } }
  if(b.dataset.del){ const sc = a[+b.dataset.del]; if(sc && confirm('Delete "' + sc.name + '"?')){ a.splice(+b.dataset.del, 1); saveScenes(a); renderScenes(); } } });
$('#share').addEventListener('click', async () => { const sc = snapshot('');
  const url = location.origin + location.pathname + '#' + sc.plugin + '|' + sc.source + '|' + sc.bpm + '|' + sc.vals.join(',') + '|' + sc.lpfx + '|' + sc.lppal;
  try { if(navigator.share) await navigator.share({ title: 'Lightpad – ' + PLUGINS[cur].title, url }); else { await navigator.clipboard.writeText(url); toast('Link copied'); } }
  catch(_){ try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch(__){ prompt('Copy the link:', url); } } });
function sceneFromHash(){ const h = decodeURIComponent(location.hash.slice(1)); if(!h) return false;
  const [plugin, src, bpm, v, lpfx, lppal] = h.split('|'); if(!PLUGINS[plugin]) return false;
  applyScene({ plugin, source: src, bpm: +bpm || 0, vals: v ? v.split(',').map(Number) : null, lpfx, lppal: lppal != null && lppal !== '' ? +lppal : null }); return true; }

// size: 16:9, a bit lower on small phones to keep it smooth
function fit(){ const small = Math.min(screen.width, screen.height) < 500; const nw = small ? 640 : 960, nh = Math.round(nw * 9 / 16);
  if(nw !== W){ W = nw; H = nh; cv.width = W; cv.height = H; if(cur){ const id = cur; cur = null; pick(id); } } }

// beat dots
const dots = $('#dots');
let last = performance.now();
function loop(now){
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  updateInput(now / 1000);
  if(cur){
    try { if(bypass) pass('LPGlitch_COPY_FS', null, [inTex], { InputTexture: 0, MaxUV: [1, 1] }); else PLUGINS[cur].frame(state, vals, dt); }
    catch(e){ showErr(e); cur = null; }
  }
  const bt = Math.floor(beatsNow()) % 4; if(dots.dataset.b != bt){ dots.dataset.b = bt; [...dots.children].forEach((d, i) => d.classList.toggle('on', i === bt)); }
  requestAnimationFrame(loop);
}
cv.width = W; cv.height = H; fit();
// compile everything once up front so switching is instant (and errors show at once); LP Flow Field isn't on this page, it has its own vertex shader
try { Object.keys(SH).filter(k => !k.endsWith('VS') && !k.startsWith('LPFlowField')).forEach(prog); } catch(e){ showErr(e); }
if(!sceneFromHash()) pick('LPArcTurn');
renderScenes();
requestAnimationFrame(loop);
window.lpTry = { pick, setSource, setBpm, get vals(){ return vals; }, PLUGINS };

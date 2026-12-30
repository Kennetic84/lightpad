// Lightpad — app state, UI and main loop.
import { Engine } from './engine.js';
import { EFFECTS, SIMS, CATS, allEffects, parsePackage, addCustomEffect, removeCustomEffect } from './effects.js';
import { PALETTES, hexToRgb, rgbToHex, rgbToHsv, hsvToRgb, mixPal } from './palettes.js';
import { Tempo, AudioBeat } from './tempo.js';
import { Touches } from './touch.js';
import { buildUniverses, universeSummary, groupSummary, PIXEL_ORDERS, LAYOUTS, PROFILES, CONTROL_CHANNELS } from './dmx.js';
import { BridgeClient } from './bridge.js';
import { Midi, midiKey, midiLabel } from './midi.js';
import { FACTORY_SCENES } from './scenes.js';
import { initResolume } from './rz.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

// ───────────────────────── state ─────────────────────────
const FADERS = [
  { k: 'master', n: 'Master', d: 1 }, { k: 'size', n: 'Size', d: .4 }, { k: 'heat', n: 'Heat', d: .5 },
  { k: 'trails', n: 'Trails', d: .35 }, { k: 'flow', n: 'Flow', d: .5 }, { k: 'speed', n: 'Speed', d: .45 }, { k: 'density', n: 'Density', d: .5 },
];
let cdOffset = 0;   // New Year countdown rehearsal: ms added to the real clock (never saved)
const emptyLayer = () => ({ fx: null, opacity: 1, blend: 'add', on: true, hold: false });
// factory scenes, so there is something good under every number from the first second
const L_ = (fx, opacity = 1, blend = 'add', hold = false) => ({ fx, opacity, blend, on: true, hold });
const FF = (o) => ({ master: 1, size: .4, heat: .5, trails: .35, flow: .5, speed: .45, density: .5, ...o });
const DEFAULT = () => ({
  v: 1,
  layers: [{ ...emptyLayer(), fx: 'glow' }, { ...emptyLayer(), fx: 'rings', opacity: .6 }, emptyLayer(), emptyLayer()],
  sel: 0,
  faders: Object.fromEntries(FADERS.map(f => [f.k, f.d])),
  mirror: 0, latch: false, blockView: false, hexView: false, hexCells: 20, markers: true,
  palIdx: 0, palette: PALETTES[0].c.slice(), palFade: 600, sceneFade: 1, customPals: [], fxMem: {}, customFx: [],
  scenes: JSON.parse(JSON.stringify(FACTORY_SCENES)),
  out: { w: 1280, h: 720, cols: 32, rows: 18, gap: .08, test: false, fps: 40, fadeIn: 40, fadeOut: 700,
    bridgeUrl: defaultBridgeUrl(), bridgeOn: ON_LAN, remote: ON_LAN ? 'send' : 'solo',   // opened from the PC's IP (a tablet, a home-screen icon): connect and play the PC straight away
    ndi: { on: false, name: 'Lightpad', res: 'out', fps: 30, smooth: true }, fade: 1, proto: 'artnet', dest: '255.255.255.255', sourceName: 'Lightpad' },
  patch: {
    pixels: { enabled: true, universe: 0, address: 1, order: 'RGB', layout: 'snake', flipY: false, gamma: false, level: 1 },
    groups: [],
    fixtures: {
      high: { enabled: false, universe: 10, address: 1, profile: 'RGB' },
      mid: { enabled: false, universe: 10, address: 11, profile: 'RGB' },
      low: { enabled: false, universe: 10, address: 21, profile: 'RGB' },
    },
  },
  input: { enabled: false, proto: 'artnet', universe: 15, address: 1, priority: 'touch' },
  tempo: { bpm: 124, source: 'intern' }, resBpm: false,   // resBpm: always use Resolume's BPM
  midi: { map: {} },
  audioMod: { target: 'none', depth: .6 }, audioIn: .5, audioFall: .35,   // sound sliders on the Play page: how much the sound does, how slowly it falls again
  text: 'LIGHTPAD',
  autoSpeed: 'rolig', autoRate: null,
  cat: 'all',
});
const ON_LAN = location.protocol === 'http:' && /^\d+\.\d+\.\d+\.\d+$/.test(location.hostname) && location.hostname !== '127.0.0.1';
function defaultBridgeUrl(){
  const h = location.hostname;
  if(location.protocol === 'http:' && (h === 'localhost' || h === '127.0.0.1' || /^\d+\.\d+\.\d+\.\d+$/.test(h))) return `ws://${location.host}/ws`;
  return 'ws://localhost:8090/ws';
}

let S = DEFAULT();
if(Math.min(screen.width, screen.height) < 700){ S.out.w = 960; S.out.h = 540; }
try { const raw = localStorage.getItem('lightpad.v1'); if(raw){ const saved = JSON.parse(raw); S = deepMerge(DEFAULT(), saved); } } catch(_){}
if(S.scenes.every(x => !x)) S.scenes = JSON.parse(JSON.stringify(FACTORY_SCENES));
while(S.scenes.length < 16) S.scenes.push(null);   // 16 scene slots
// 4 layers (was 6): effects on layer 5–6 move into a free slot among 1–4, so nothing you saved disappears if there is room
function fitLayers(ls){ if(!ls || ls.length <= 4) return ls; const keep = ls.slice(0, 4);
  for(const L of ls.slice(4)) if(L && L.fx){ const free = keep.findIndex(k => !k || !k.fx); if(free >= 0) keep[free] = L; }
  return keep; }
S.layers = fitLayers(S.layers); while(S.layers.length < 4) S.layers.push(emptyLayer()); if(S.sel > 3) S.sel = 0;
S.scenes.forEach(sc => { if(sc && sc.layers) sc.layers = fitLayers(sc.layers); });
function deepMerge(a, b){
  if(Array.isArray(a)) return Array.isArray(b) ? b : a;
  if(a && typeof a === 'object'){ const o = { ...a }; for(const k in b) o[k] = k in a ? deepMerge(a[k], b[k]) : b[k]; return o; }
  return b === undefined ? a : b;
}
// ?output = clean render-only view (for OBS Browser Source → NDI, or a second screen). It mirrors the main window via the bridge.
const OUTPUT_ONLY = new URLSearchParams(location.search).has('output');
if(OUTPUT_ONLY){ document.documentElement.classList.add('outonly'); S.out.remote = 'recv'; S.out.bridgeOn = true; S.markers = false; }
let saveT = 0;
function save(){ if(OUTPUT_ONLY) return; clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem('lightpad.v1', JSON.stringify(S)); } catch(_){} }, 300); }

// ───────────────────────── engine ─────────────────────────
const canvas = $('#gl');
// GPU reset (driver crash, sleep): state is saved, so simply reload
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); $('#loading').classList.remove('off'); $('#loading').innerHTML = '<span>Grafikkortet blev nulstillet – genstarter…</span>'; setTimeout(() => location.reload(), 1200); });
let E;
try { E = new Engine(canvas); }
catch(err){ $('#loading').innerHTML = `<span>${esc(err.message)}</span>`; throw err; }
E.resize(S.out.w, S.out.h); E.setGrid(S.out.cols, S.out.rows);
const touches = new Touches(canvas);
if(S.out.remote === 'send' && !OUTPUT_ONLY) S.out.ndi.on = false;   // a tablet playing the PC never starts with NDI on: it makes the touches stutter
const tempo = new Tempo(S.tempo.bpm);
const bridge = new BridgeClient();
let rz = null;   // Resolume tab (set up further down)
const audio = new AudioBeat(() => { if(S.tempo.source === 'lyd') tempo.onset(); });   // follows the music gently, never hard-resets the beat

let palNow = S.palette.map(hexToRgb), palFrom = palNow, palTo = palNow, palT = 1;
let palDur = 600;
function setPalette(hexes, idx, fadeMs){
  S.palette = hexes.slice(); if(idx !== undefined) S.palIdx = idx; palDur = fadeMs ?? S.palFade;
  if(idx !== undefined && idx >= 0){ S.palUse = S.palUse || {}; const nm = (allPalettes()[idx] || {}).name; if(nm) S.palUse[nm] = (S.palUse[nm] || 0) + 1; }
  palFrom = palNow.map(c => c.slice()); palTo = hexes.map(hexToRgb); palT = palDur > 0 ? 0 : 1; if(palT >= 1) palNow = palTo;
  updateAccent(); save(); renderColour(); renderQuickPal();
  clearTimeout(setPalette.t); setPalette.t = setTimeout(() => { if(thumbs._pal && thumbs._pal !== S.palette.join()) makeThumbs(); }, 1500);
}
// ── quick colours on the Play page: 8 most used palettes, the three colours, and Hue that turns them all ──
let qpBase = null, qpRot = '';
function quickPals(){ const all = allPalettes(), use = S.palUse || {};
  return all.map((p, i) => ({ p, i, n: use[p.name] || 0 })).sort((a, b) => b.n - a.n || a.i - b.i).slice(0, 8); }
function renderQuickPal(){ const box = $('#qpPals'); if(!box) return;
  box.innerHTML = quickPals().map(({ p, i }) => `<button class="qp ${i === S.palIdx ? 'on' : ''}" data-qp="${i}" title="${esc(p.name)}">${p.c.map(c => `<i style="background:${c}"></i>`).join('')}</button>`).join('');
  document.querySelectorAll('[data-qc]').forEach(inp => { const c = S.palette[+inp.dataset.qc]; if(c && document.activeElement !== inp) inp.value = c; });
  if(S.palette.join() !== qpRot){ qpBase = null; $('#qpHue').value = 0; } }
function updateAccent(){
  const [l, m, h] = S.palette; const r = document.documentElement.style;
  const lum = c => { const [a, b, d] = hexToRgb(c); return .2126 * a + .7152 * b + .0722 * d; };
  // accent must stay readable on the dark case: pick the brighter of MID/HIGH when MID is very dark
  const acc = lum(m) < .18 ? h : m;
  r.setProperty('--acc', acc); r.setProperty('--acc2', lum(h) < .25 ? '#ffffff' : h); r.setProperty('--low', l);
}

// ───────────────────────── tabs / page switching ─────────────────────────
let page = 'play';
$('#tabs').addEventListener('click', e => { const b = e.target.closest('button'); if(!b) return; showPage(b.dataset.page); });
function showPage(p){
  page = p; $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.page === p));
  $$('.page').forEach(s => s.classList.toggle('on', s.id === 'page-' + p));
  if(p === 'play') fitStage();
  if(p === 'colour') renderColour();
  if(p === 'patch') renderPatch();
  if(p === 'output') renderOutput();
  if(p === 'input') renderInput();
  if(rz) rz.show(p === 'resolume');
  if(location.hash.slice(1) !== p) history.replaceState(null, '', p === 'play' ? location.pathname + location.search : '#' + p);
}
window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if(['play', 'colour', 'patch', 'output', 'input', 'resolume', 'extra'].includes(h)) showPage(h); });

function toast(msg){ const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 1600); }

// ───────────────────────── stage fit ─────────────────────────
let fmtFromPC = false;
function renderFmtTag(){ const t = $('#fmtTag'); if(t) t.textContent = S.out.w + ' × ' + S.out.h + (fmtFromPC && S.out.remote === 'send' ? ' · from PC' : ''); }
function fitStage(){
  const wrap = $('#stagewrap'), st = $('#stage'); const ar = S.out.w / S.out.h;
  renderFmtTag();
  if(OUTPUT_ONLY){ let w = innerWidth, h = innerWidth / ar; if(h > innerHeight){ h = innerHeight; w = h * ar; } st.style.width = w + 'px'; st.style.height = h + 'px'; touches.aspect = ar; return; }
  const narrow = matchMedia('(max-width:820px)').matches;
  if(narrow){ const w = wrap.clientWidth || innerWidth - 20; wrap.style.height = Math.round(w / ar) + 'px'; st.style.width = w + 'px'; st.style.height = Math.round(w / ar) + 'px'; touches.aspect = ar; return; }
  // wide formats (LED strips, panoramas): stage across the whole top, controls underneath
  const wide = ar >= 2.6; document.body.classList.toggle('wide', wide);
  if(wide){ const W = wrap.clientWidth - 2; const h = Math.min(Math.round(W / ar), Math.round(innerHeight * .45));
    wrap.style.height = (h + 2) + 'px'; st.style.width = Math.floor(h * ar) + 'px'; st.style.height = h + 'px'; touches.aspect = ar; return; }
  wrap.style.height = '';
  const W = wrap.clientWidth - 2, H = wrap.clientHeight - 2;
  let w = W, h = W / ar; if(h > H){ h = H; w = H * ar; }
  st.style.width = Math.floor(w) + 'px'; st.style.height = Math.floor(h) + 'px'; touches.aspect = ar;
}
new ResizeObserver(() => fitStage()).observe($('#stagewrap'));
addEventListener('resize', fitStage);

// ───────────────────────── faders ─────────────────────────
function buildFaders(){
  $('#faders').innerHTML = FADERS.map(f => `<div class="fader ${f.k === 'master' ? 'master' : ''}" data-k="${f.k}">
    <span class="val"></span><div class="track" role="slider" aria-label="${f.n}" tabindex="0"><div class="fill"></div><div class="cap"></div><div class="lvl"></div></div><label>${f.n}</label>${f.k === 'master' && false ? '' : '<button class="fa" title="Sound drives this fader on the selected layer (the fader is the ceiling)">♪</button>'}</div>`).join('');
  $$('.fader').forEach(el => {
    const k = el.dataset.k, tr = el.querySelector('.track'); let last = 0, y0 = 0, v0 = 0;
    // relative drag: touching a fader never makes the level jump (safe for Master in a live show)
    tr.addEventListener('pointerdown', e => { e.preventDefault(); tr.setPointerCapture(e.pointerId);
      const now = performance.now();
      if(now - last < 300 && k !== 'master'){ S.faders[k] = FADERS.find(f => f.k === k).d; updateFader(k); save(); last = 0; }   // double-tap = default (never on Master)
      else last = now;
      y0 = e.clientY; v0 = S.faders[k]; });
    tr.addEventListener('pointermove', e => { if(!tr.hasPointerCapture(e.pointerId)) return; const h = tr.getBoundingClientRect().height;
      S.faders[k] = clamp(v0 + (y0 - e.clientY) / h); updateFader(k); save(); });
    tr.addEventListener('keydown', e => { const d = { ArrowUp: .05, ArrowRight: .05, ArrowDown: -.05, ArrowLeft: -.05 }[e.key]; if(d){ e.preventDefault(); S.faders[k] = clamp(S.faders[k] + d); updateFader(k); save(); } });
    // sound on a fader: tap its name (or right-click the fader) → the music drives it on the selected layer, the fader sets how high it may go
    const toggleAud = e => { e.preventDefault(); const L = S.layers[S.sel]; if(!L || !L.fx) return toast('Pick a layer first');
      const ks = audKeys(L); L.audio = ks.includes(k) ? ks.filter(x => x !== k) : [...ks, k]; if(!L.audio.length) delete L.audio;
      if(L.audio && !audio.ok) toast('Start the microphone under Input → Tempo source'); updateFaderLabels(); save(); };
    const fa = el.querySelector('button.fa'); if(fa) fa.addEventListener('click', toggleAud);
    updateFader(k);
  });
  // ↺ puts the selected layer's effect back to its default faders
  $('#faders').insertAdjacentHTML('beforeend', '<button class="freset" id="fReset" title="Reset this effect\'s faders to default">↺</button>');
  $('#fReset').addEventListener('click', () => { const L = S.layers[S.sel]; if(!L || !L.fx) return; const d = FDEF(EFFECTS.find(e => e.id === L.fx)); PER.forEach(k => { S.faders[k] = d[k]; updateFader(k); }); toast('Faders reset'); save(); });
}
// while sound drives a fader, a thin line inside it shows where the music has it right now
function showAudLevels(){ const ks = audKeys(S.layers[S.sel]); const on = ks.length && audio.ok;
  FADERS.forEach(f => { const el = $(`.fader[data-k="${f.k}"] .lvl`); if(!el) return; const act = on && ks.includes(f.k);
    el.style.display = act ? 'block' : 'none'; if(act){ const d = S.audioMod.depth; el.style.bottom = (S.faders[f.k] * (1 - d + d * audioEnv) * 100) + '%'; } }); }
const audKeys = L => !L || !L.audio ? [] : Array.isArray(L.audio) ? L.audio : [L.audio === 'lys' ? 'master' : L.audio];
function updateFader(k){
  const el = $(`.fader[data-k="${k}"]`); if(!el) return; const v = S.faders[k];
  el.querySelector('.fill').style.height = v * 100 + '%'; el.querySelector('.cap').style.bottom = v * 100 + '%';
  const fx = EFFECTS.find(e => e.id === (S.layers[S.sel] || {}).fx); const st = fx && fx.steps && fx.steps[k];   // stepped faders show their beat value
  el.querySelector('.val').textContent = st ? (st.find(([lim]) => v < lim) || st[st.length - 1])[1] : Math.round(v * 100); el.querySelector('.track').setAttribute('aria-valuenow', Math.round(v * 100));
}

// ───────────────────────── layers ─────────────────────────
// your own effects (made with Claude) are added to the library before anything compiles
(S.customFx || []).forEach(d => { try { addCustomEffect(d); } catch(_){} });
const SELFRUN = new Set(EFFECTS.filter(e => e.selfrun).map(e => e.id));
const TWOSHOT = new Set(EFFECTS.filter(e => e.twoshot).map(e => e.id));
// faders take the selected layer's own names where the effect defines them (fx Techno: "Dybde" instead of Density)
function updateFaderLabels(){
  const fx = EFFECTS.find(e => e.id === (S.layers[S.sel] || {}).fx); const kn = (fx && fx.knobs) || {};
  const off = kn.off || [];   // faders this effect doesn't use are dimmed
  FADERS.forEach(f => { const el = $(`.fader[data-k="${f.k}"] label`); if(!el) return; const unused = off.includes(f.k); el.textContent = unused ? '—' : kn[f.k] || f.n; el.title = unused ? f.n + ' (not used by this effect)' : f.n; el.classList.toggle('custom', !!kn[f.k]); el.closest('.fader').classList.toggle('unused', unused);
    const aud = audKeys(S.layers[S.sel]).includes(f.k); el.closest('.fader').classList.toggle('aud', aud); updateFader(f.k); });
}
const fxName = id => ((allEffects().find(e => e.id === id) || {}).name || id) + (id === 'newyear' && cdOffset ? ' · REHEARSAL' : '');
const BLENDS = ['add', 'screen', 'max', 'mask'];
const SRCS = ['all', 'local', 'remote']; const SRC_N = { all: 'BOTH', local: 'PC', remote: 'IPAD' };
const BLEND_N = { add: 'ADD', screen: 'SCREEN', max: 'MAX', mask: 'MASK' };
function renderLayers(){
  setTimeout(updateFaderLabels, 0);
  $('#layers').innerHTML = S.layers.map((L, i) => !L.fx ? `<div class="slot empty ${i === S.sel ? 'sel' : ''}" data-i="${i}"><button class="sl-name" data-a="sel">${i === S.sel ? 'Pick an effect →' : '+ Empty layer'}<small>${i + 1}</small></button></div>` : `<div class="slot ${i === S.sel ? 'sel' : ''} ${L.fx ? '' : 'empty'} ${L.on ? '' : 'off'}" data-i="${i}">
    <button class="sl-name" data-a="sel">${L.fx ? esc(fxName(L.fx)) : 'Empty layer'}<small>${i + 1}</small></button>
    <div class="sl-op" data-a="op"><i style="width:${L.opacity * 100}%"></i><span>${Math.round(L.opacity * 100)}%</span></div>
    <div class="sl-row"><button data-a="on" class="${L.on ? 'on' : ''}">${L.on ? 'ON' : 'OFF'}</button><button data-a="blend">${BLEND_N[L.blend]}</button><button data-a="hold" class="hold ${L.hold ? 'on' : ''}" title="Only while you touch">HOLD</button><button data-a="del" class="del" title="Remove the effect from this layer">✕</button>${audKeys(L).length ? '<i class="audmark" title="Sound drives faders on this layer">♪</i>' : ''}${S.out.remote !== 'solo' ? `<button data-a="src" class="src ${L.src && L.src !== 'all' ? 'on' : ''}" title="Who drives this layer: both, only the PC or only the iPad">${SRC_N[L.src || 'all']}</button>` : ''}</div>
  </div>`).join('');
}
$('#layers').addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); const slot = e.target.closest('.slot'); if(!b || !slot) return;
  const i = +slot.dataset.i, L = S.layers[i], a = b.dataset.a;
  if(a === 'sel'){ if(S.sel === i && L.fx && e.detail === 2){ S.layers[i] = emptyLayer(); toast('Layer cleared'); } S.sel = i; }
  else if(a === 'on') L.on = !L.on;
  else if(a === 'blend') L.blend = BLENDS[(BLENDS.indexOf(L.blend) + 1) % BLENDS.length];
  else if(a === 'hold') L.hold = !L.hold;
  else if(a === 'del'){ S.layers[i] = emptyLayer(); toast('Layer ' + (i + 1) + ' cleared'); }
  else if(a === 'src') L.src = SRCS[(SRCS.indexOf(L.src || 'all') + 1) % SRCS.length];
  else return;
  renderLayers(); renderFxGrid(); save();
});
$('#layers').addEventListener('pointerdown', e => {
  const op = e.target.closest('.sl-op'); if(!op) return; e.preventDefault(); op.setPointerCapture(e.pointerId);
  const i = +op.closest('.slot').dataset.i;
  const set = ev => { const r = op.getBoundingClientRect(); S.layers[i].opacity = clamp((ev.clientX - r.left) / r.width);
    op.querySelector('i').style.width = S.layers[i].opacity * 100 + '%'; op.querySelector('span').textContent = Math.round(S.layers[i].opacity * 100) + '%'; save(); };
  set(e); const mv = ev => set(ev); const up = () => { op.removeEventListener('pointermove', mv); op.removeEventListener('pointerup', up); };
  op.addEventListener('pointermove', mv); op.addEventListener('pointerup', up);
});

// ───────────────────────── effect browser ─────────────────────────
function renderCats(){
  $('#cats').innerHTML = [{ id: 'all', name: 'All' }, ...CATS].map(c => `<button data-c="${c.id}" class="${S.cat === c.id ? 'on' : ''}">${c.name}</button>`).join('')
    + `<button data-c="clear">Clear layer</button>`;
}
$('#cats').addEventListener('click', e => { const b = e.target.closest('button'); if(!b) return;
  if(b.dataset.c === 'clear'){ S.layers[S.sel] = emptyLayer(); renderLayers(); renderFxGrid(); save(); return; }
  S.cat = b.dataset.c; renderCats(); renderFxGrid(); save(); });
let fxGridKey = '';
function renderFxGrid(){
  const cur = S.layers[S.sel].fx;
  // rebuilding 60+ thumbnail buttons is heavy: only do it when the list or the pictures changed, otherwise just move the highlight
  const key = S.cat + '|' + allEffects().length + '|' + (thumbs._pal || '') + '|' + Object.keys(thumbs).length + '|' + Object.keys(E.errors).length;
  if(key === fxGridKey){ $$('#fxgrid .fx').forEach(b => b.classList.toggle('on', b.dataset.id === cur)); return; }
  fxGridKey = key;
  const list = allEffects().filter(e => S.cat === 'all' || e.cat === S.cat);
  const addTile = S.cat === 'custom' ? '<button class="fx addfx" id="addFx" title="Make or load your own effect"><span>+ New effect</span></button>' : '';
  $('#fxgrid').innerHTML = list.map(e => `<button class="fx ${e.id === cur ? 'on' : ''} ${E.errors[e.id] ? 'err' : ''} ${thumbs[e.id] ? 'th' : ''}" data-id="${e.id}" data-cat="${e.cat}" style="${thumbs[e.id] ? `background-image:url(${thumbs[e.id]})` : ''}"><span>${esc(e.name)}</span>${e.flash ? '<em>HOLD</em>' : ''}</button>`).join('') + addTile;
}
$('#fxgrid').addEventListener('click', e => { const b = e.target.closest('.fx'); if(!b) return;
  if(b.id === 'addFx'){ openCustomSheet(); return; }
  const L = S.layers[S.sel]; const fx = allEffects().find(x => x.id === b.dataset.id);
  // media effects: pick a file the first time, or when you tap the effect that is already on the layer
  if(fx.media && (!mediaLoaded || L.fx === fx.id)) $('#mediaFile').click();
  if(fx.textfx && L.fx === fx.id) openTextSheet();
  if(fx.cdfx && L.fx === fx.id) openCdSheet();
  else if(fx.cdfx && L.fx !== fx.id) toast('New Year countdown – tap it again to rehearse');
  if(!L.fx) L.on = true;
  // each effect remembers its own faders from last time (or starts at the defaults)
  if(L.fx && L.f) S.fxMem[L.fx] = { ...L.f };
  if(L.fx !== fx.id){ L.f = { ...(S.fxMem[fx.id] || FDEF(fx)) }; selShown = null; }
  L.fx = fx.id; L.hold = !!fx.flash;
  // with Latch on and nothing lit, a new effect starts right away from the middle instead of waiting for a touch
  if(S.latch && !SELFRUN.has(fx.id) && !touches.slots.some(s => s.down || s.latched)){ touches.inject(0, .5, .5, true); Object.assign(touches.slots[0], { latched: true, anchor: [.5, .5] }); }
  if(E.errors[fx.id]) toast('This effect can\'t run on this device');
  renderLayers(); renderFxGrid(); save(); });

// ── media (image / video) for the media effects ──
let mediaLoaded = false;
function loadMediaFrom(el){ E.setMedia(el); mediaLoaded = true; }
$('#mediaFile').addEventListener('change', e => {
  const f = e.target.files && e.target.files[0]; if(!f) return; const url = URL.createObjectURL(f);
  if(f.type.startsWith('video')){
    const v = document.createElement('video'); v.muted = true; v.loop = true; v.playsInline = true; v.src = url;
    v.addEventListener('loadeddata', () => { loadMediaFrom(v); v.play().catch(() => {}); toast('Video loaded (not saved)'); }, { once: true });
    v.addEventListener('error', () => toast('Could not play the video'), { once: true });
  } else {
    const img = new Image(); img.onload = () => {
      // keep a downscaled copy so the image survives a reload
      const k = Math.min(1, 1024 / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); loadMediaFrom(c);
      try { localStorage.setItem('lightpad.media', c.toDataURL('image/jpeg', .85)); bridge.relay({ media: 'reload' }); } catch(_){}
      URL.revokeObjectURL(url); toast('Image loaded'); };
    img.onerror = () => toast('Could not read the image'); img.src = url;
  }
  e.target.value = '';
});
// ── Extra tab: YouTube clip → bridge downloads it (yt-dlp) → plays on the selected layer as "Video (as is)" ──
let ytHist = []; try { ytHist = JSON.parse(localStorage.getItem('lightpad.yt') || '[]'); } catch(_){}
function bridgeHttp(){ const u = (bridge.url || '').replace(/^ws/, 'http'); try { return new URL(u).origin; } catch(_){ return location.origin; } }
function ytSay(t){ $('#ytStatus').textContent = t; }
function renderYtList(){
  $('#ytList').innerHTML = ytHist.length ? '<h3 style="font-size:16px;margin-top:6px">Fetched</h3>' + ytHist.map(v => `<div class="row cfx"><span>${esc(v.title || v.id)}</span><span><button class="btn" data-ytplay="${esc(v.id)}">Play</button> <button class="btn" data-ytshow="${esc(v.id)}" title="Show the file in its folder on the PC">📁</button> <button class="btn" data-ytdel="${esc(v.id)}">✕</button></span></div>`).join('') : '';
}
let ytVid = null, ytAud = null, ytSound = localStorage.getItem('lightpad.ytSound') === '1';
// the sound comes as its own file: keep it locked to the picture (the video is the clock, the sound follows it)
function ytSyncAud(){ const v = ytVid, a = ytAud; if(!v || !a || v.paused) return;
  if(Math.abs(a.currentTime - v.currentTime) > .08) a.currentTime = v.currentTime; if(a.paused) a.play().catch(() => {}); }
setInterval(ytSyncAud, 1000);
function ytStop(){ [ytVid, ytAud].forEach(el => { if(el){ try { el.pause(); } catch(_){} } }); ytAud = null; }
// put a playing clip on a layer as the plain video effect
function ytToLayer(li, v){
  loadMediaFrom(v); const L = S.layers[li]; const fx = allEffects().find(x => x.id === 'video_raw');
  if(L.fx && L.f) S.fxMem[L.fx] = { ...L.f };
  if(L.fx !== fx.id){ L.f = { ...(S.fxMem[fx.id] || FDEF()) }; }
  L.f.trails = 0;                                                         // a YouTube clip always starts clean – no trails
  L.fx = fx.id; L.hold = false; L.on = true; renderLayers(); renderFxGrid(); save(); }
function ytMake(src, audio, from){
  const v = document.createElement('video'); v.crossOrigin = 'anonymous'; v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto'; v.src = bridgeHttp() + src;
  let a = null; if(audio){ a = new Audio(bridgeHttp() + audio); a.preload = 'auto'; a.loop = true; }
  if(from){ const seek = () => { v.currentTime = from; if(a) a.currentTime = from; }; v.addEventListener('loadedmetadata', seek, { once: true }); }
  v.addEventListener('seeked', () => { if(ytAud === a && a && !v.paused) a.currentTime = v.currentTime; });   // loops and jumps keep the sound in step
  return { v, a }; }
function ytPlay(src, id, title, audio){
  ytStop();                                                              // the clip before stops – no two soundtracks at once
  const { v, a } = ytMake(src, audio && ytSound ? audio : null, 0); ytVid = v; ytAud = a;
  v.addEventListener('loadeddata', () => {
    v.play().catch(() => {}); if(a) a.play().catch(() => toast('Sound blocked by the browser – tap the screen and press Play again'));
    ytToLayer(S.sel, v);
    ytSay('Playing on layer ' + (S.sel + 1) + ': ' + (title || id) + (a ? ' – with sound' : '')); toast('YouTube clip playing');
  }, { once: true });
  v.addEventListener('error', () => ytSay('Could not play the downloaded file.'), { once: true });
}
// ── a clip started from another program on the bridge: { clip: { id, in: ms } } loads it and starts the picture on time (no sound from here), { clip: { stop: 1 } } stops it ──
let rcVid = null, rcT = null;
function remoteClip(c){ clearTimeout(rcT);
  if(c.stop){ if(rcVid){ try { rcVid.pause(); } catch(_){} if(ytVid === rcVid) ytVid = null; } rcVid = null; rcT = null; return; }
  if(!/^[\w-]{11}$/.test(c.id || '')) return; const end = performance.now() + (+c.in || 0), v = ytMake('/ytcache/' + c.id + '.mp4', null, +c.from || 0).v; v.loop = false; v.load(); rcVid = v; if(ytAud){ try { ytAud.pause(); } catch(_){} ytAud = null; }   // the other program has the sound
  rcT = setTimeout(() => { if(rcVid !== v) return; ytStop(); ytVid = v; loadMediaFrom(v); v.play().catch(() => {}); }, Math.max(0, end - performance.now())); }
// ── midnight cue: a fetched clip (sound only, or picture + sound on a layer) that starts on the stroke of 00:00:00 ──
// Only the PC that makes the picture plays it (not the iPad remote, not the output window). Works in rehearsal too.
const CUE0 = { id: '', mode: 'audio', layer: 2, from: 0, lead: 0 };
let cue = { ...CUE0, ...(() => { try { return JSON.parse(localStorage.getItem('lightpad.cue') || '{}'); } catch(_){ return {}; } })() };
let cueEl = null, cueFired = false, cueTimer = null, cuePrevLeft = null;
const cueHere = () => !OUTPUT_ONLY && S.out.remote !== 'send';
function cueSave(){ try { localStorage.setItem('lightpad.cue', JSON.stringify(cue)); } catch(_){} cueReset(); }
function cueReset(){ clearTimeout(cueTimer); cueTimer = null; cueFired = false;
  if(cueEl){ [cueEl.v, cueEl.a].forEach(el => { if(el){ try { el.pause(); } catch(_){} } }); if(ytVid === cueEl.v) ytVid = null; if(ytAud === cueEl.a) ytAud = null; } cueEl = null; renderCue(); }
function cuePrepare(){                                                    // load both files and park them at the start point
  if(cueEl || !cue.id) return;
  const h = ytHist.find(x => x.id === cue.id); if(!h || !h.audio) return;
  const m = ytMake(h.src || '/ytcache/' + h.id + '.mp4', h.audio, cue.from); m.v.loop = false; m.a.loop = false; cueEl = m; renderCue(); }
function cueFire(){
  if(cueFired || !cueEl) return; cueFired = true; clearTimeout(cueTimer); cueTimer = null; const { v, a } = cueEl;
  ytStop(); ytVid = v; ytAud = a;
  a.play().catch(() => toast('The browser blocked the midnight sound – click anywhere in Lightpad once before midnight'));
  v.play().catch(() => {});                                              // also with sound only: the picture runs unseen as the clock the sound follows
  if(cue.mode === 'video') ytToLayer(Math.max(0, Math.min(S.layers.length - 1, cue.layer - 1)), v);
  renderCue(); }
function cueTickLeft(left){                                               // called every frame with the seconds to midnight
  if(!cue.id || !cueHere()) return;
  if(rcT !== null){ if(cueEl) cueReset(); cuePrevLeft = left; cueFired = left < 1; return; }   // another program on the bridge plays the midnight clip and its sound – never two at once
  if(cuePrevLeft !== null && left - cuePrevLeft > 2) cueReset();         // the clock jumped back (a new rehearsal): arm again
  cuePrevLeft = left;
  const t = left - (cue.lead || 0);                                       // lead: start this many seconds BEFORE midnight (e.g. a drop that lands on 00:00)
  if(t > 0 && t < 90) cuePrepare();
  if(!cueFired && cueEl && t > 0 && t < 1.2 && !cueTimer) cueTimer = setTimeout(cueFire, t * 1000);   // to the millisecond, not just the next frame
  if(!cueFired && cueEl && t <= 0 && t > -5) cueFire(); }
function renderCue(){ if(!$('#cueClip')) return;
  const h = ytHist.find(x => x.id === cue.id);
  $('#cueClip').innerHTML = '<option value="">– nothing –</option>' + ytHist.map(x => `<option value="${esc(x.id)}" ${x.id === cue.id ? 'selected' : ''}>${esc(x.title || x.id)}</option>`).join('');
  document.querySelectorAll('[data-cuem]').forEach(b => b.classList.toggle('on', b.dataset.cuem === cue.mode));
  $('#cueLayer').value = cue.layer; $('#cueLayerRow').hidden = cue.mode !== 'video'; $('#cueFrom').value = cue.from || 0; $('#cueLead').value = cue.lead || 0;
  $('#cueState').textContent = !ytHist.length ? 'Fetch the song first under Extra → YouTube – then pick it here.'
    : !cue.id ? 'Nothing starts at midnight.' : h && !h.audio ? (bridge.status === 'online' ? 'Fetching the sound for this clip…' : 'This clip has no sound yet – connect the bridge and pick it again.') : !cueHere() ? 'This device is a remote – the PC plays the midnight cue.'
    : cueFired ? '▶ Playing.' : cueEl ? '✓ Loaded and waiting for ' + (cue.lead ? cue.lead + ' s before ' : '') + 'midnight.' : 'Loads itself 90 s before midnight (start a rehearsal at 23:59:30 to test it).'; }
bridge.onYt = m => {
    if(m.state === 'start') ytSay('Downloading…');
  else if(m.state === 'progress') ytSay('Downloading… ' + Math.round(m.pct) + ' %');
  else if(m.state === 'error') ytSay(m.error === 'missing' ? 'yt-dlp is not installed on the PC. Run "winget install yt-dlp" in a terminal (or put yt-dlp.exe in the Lightpad folder) and restart the bridge.' : 'YouTube: ' + m.error);
  else if(m.state === 'done'){
    const old = ytHist.find(x => x.id === m.id); const title = m.title || (old && old.title) || m.id;
    ytHist = [{ id: m.id, title, src: m.src, audio: m.audio || (old && old.audio) || null }, ...ytHist.filter(x => x.id !== m.id)].slice(0, 20);
    try { localStorage.setItem('lightpad.yt', JSON.stringify(ytHist)); } catch(_){}
    renderYtList(); renderCue();
    if(m.prep){ ytSay('Ready for midnight: ' + title); return; }
    ytSay('Loading…'); ytPlay(m.src, m.id, title, m.audio);
  }
};
$('#ytFolder').addEventListener('click', () => { if(bridge.status !== 'online'){ ytSay('The bridge is not connected.'); return; } bridge.json({ t: 'ytopen' }); toast('Opening the folder on the PC'); });
$('#ytSound').checked = ytSound;
$('#ytSound').addEventListener('change', e => { ytSound = e.target.checked; try { localStorage.setItem('lightpad.ytSound', ytSound ? '1' : '0'); } catch(_){}
  if(ytAud) ytAud.muted = !ytSound;                                        // mutes / unmutes the clip that's playing now
  else if(ytVid && ytSound) toast('Press Play on the clip again to fetch its sound'); });
$('#ytForm').addEventListener('submit', e => { e.preventDefault(); const url = $('#ytUrl').value.trim(); if(!url) return;
  if(bridge.status !== 'online'){ ytSay('The bridge is not connected – start it on the PC and turn Bridge on under Output.'); return; }
  ytSay('Asking the bridge…'); bridge.json({ t: 'yt', url, sound: ytSound }); });
$('#ytList').addEventListener('click', e => {
  const sf = e.target.closest('[data-ytshow]'); if(sf){ if(bridge.status !== 'online'){ ytSay('The bridge is not connected.'); return; } bridge.json({ t: 'ytopen', id: sf.dataset.ytshow }); toast('Opening the folder on the PC'); return; }
  const p = e.target.closest('[data-ytplay]'); if(p){ if(bridge.status !== 'online'){ ytSay('The bridge is not connected.'); return; } bridge.json({ t: 'yt', url: 'https://youtu.be/' + p.dataset.ytplay, sound: ytSound }); return; }
  const d = e.target.closest('[data-ytdel]'); if(d){ ytHist = ytHist.filter(x => x.id !== d.dataset.ytdel); try { localStorage.setItem('lightpad.yt', JSON.stringify(ytHist)); } catch(_){} renderYtList(); }
});
renderYtList(); renderCue();
try { const d = localStorage.getItem('lightpad.media'); if(d){ const img = new Image(); img.onload = () => loadMediaFrom(img); img.src = d; } } catch(_){}

// ── text layer ──
const TEXT_FONT = "'Barlow Condensed', 'Arial Narrow', Arial, sans-serif";
function applyText(){ E.setText(S.text || ' ', TEXT_FONT); }
applyText(); if(document.fonts && document.fonts.ready) document.fonts.ready.then(applyText);
function openTextSheet(){ $('#textIn').value = S.text; $('#textSheet').hidden = false; setTimeout(() => $('#textIn').select(), 30); }
$('#textForm').addEventListener('submit', e => { e.preventDefault(); S.text = $('#textIn').value.trim() || ' '; applyText(); save(); $('#textSheet').hidden = true; });
$('#textCancel').addEventListener('click', () => $('#textSheet').hidden = true);
$('#textSheet').addEventListener('click', e => { if(e.target.id === 'textSheet') $('#textSheet').hidden = true; });

// ── New Year countdown: counts down to the next midnight, then fireworks and "HAPPY NEW YEAR" ──
// Rehearsal moves the clock (cdOffset, ms). It is never saved, so after a reload the real night always runs on the real clock.
let cdLast = { left: 8.6, fade: 1 };
const pad2 = n => String(n).padStart(2, '0');
function cdInfo(){
  const now = new Date(Date.now() + cdOffset), prev = new Date(now); prev.setHours(0, 0, 0, 0);
  const mid = new Date(prev); mid.setDate(mid.getDate() + 1);
  const since = (now - prev) / 1000;
  if(since < 6 * 3600){   // from 00:00 to 06:00: it's the new year
    const yr = String(prev.getMonth() === 0 ? prev.getFullYear() : prev.getFullYear() + 1);
    // "2027" first, then "HAPPY NEW YEAR" and the year take turns
    let str, u, len;
    if(since < 5){ str = yr; u = since; len = 5; }
    else { const ph = (since - 5) % 9; if(ph < 5){ str = ['HAPPY NEW YEAR', 'HAPPY\nNEW YEAR', 'HAPPY\nNEW\nYEAR'][cdLines() - 1]; u = ph; len = 5; } else { str = yr; u = ph - 5; len = 4; } }
    const fade = Math.max(0, Math.min(1, since < 5 ? 1 : u / .4, (len - u) / .4));
    return { left: -since, fade, str };
  }
  const left = (mid - now) / 1000, n = Math.ceil(left);
  const str = n > 3600 ? `${Math.floor(n / 3600)}:${pad2(Math.floor(n % 3600 / 60))}:${pad2(n % 60)}` : n > 60 ? `${Math.floor(n / 60)}:${pad2(n % 60)}` : String(n);
  return { left, fade: 1, str };
}
// how HAPPY NEW YEAR is set: 1 = one line, 2 = HAPPY over NEW YEAR, 3 = one word per line (kept on the layer, so it follows scenes and the iPad)
const cdLines = () => Math.min(3, Math.max(1, ((S.layers || []).find(l => l && l.fx === 'newyear') || {}).cdLines || 1));
function setCdLines(n){ S.layers.forEach(l => { if(l && l.fx === 'newyear') l.cdLines = n; }); save(); renderCdLines(); renderLayers(); }
function renderCdLines(){ const n = cdLines(); document.querySelectorAll('[data-cdl]').forEach(b => b.classList.toggle('on', +b.dataset.cdl === n));
  const st = ((S.layers || []).find(l => l && l.fx === 'newyear') || {}).owlStyle || 0; document.querySelectorAll('[data-owl]').forEach(b => b.classList.toggle('on', +b.dataset.owl === st));
  const ly = (S.layers || []).find(l => l && l.fx === 'newyear') || {}; $('#cdX').value = Math.round((ly.cdX ?? .5) * 100);
  const tc = ly.cdTouch !== false; document.querySelectorAll('[data-cdt]').forEach(b => b.classList.toggle('on', (b.dataset.cdt === '1') === tc)); }
function setCdX(v){ S.layers.forEach(l => { if(l && l.fx === 'newyear') l.cdX = v; }); save(); }
function setCdTouch(on){ S.layers.forEach(l => { if(l && l.fx === 'newyear') l.cdTouch = on; }); save(); renderCdLines(); renderLayers(); }
function setOwlStyle(n){ S.layers.forEach(l => { if(l && l.fx === 'newyear') l.owlStyle = n; }); save(); renderCdLines(); renderLayers(); }
// YouTube sound only plays while the clip is actually used: on a layer that is on (live, in Prep or still fading out).
// Pick another look and it fades away within half a second; bring the clip back and the sound comes back in step.
// The midnight cue in "Sound only" mode is the exception – it plays on its own.
let _mfx = null, _mfxN = -1;
function mediaFx(){ const all = allEffects(); if(all.length !== _mfxN){ _mfxN = all.length; _mfx = new Set(all.filter(e => /uMedia/.test(e.src || '')).map(e => e.id)); } return _mfx; }
const usesMedia = ls => (ls || []).some(l => l && l.fx && mediaFx().has(l.fx) && l.on !== false && (l.opacity ?? 1) > .01);
let ytLastT = performance.now();
function ytGuard(){ const now = performance.now(), dt = Math.min(.2, (now - ytLastT) / 1000); ytLastT = now;
  const a = ytAud, v = ytVid; if(!a) return;
  const soloCue = cueEl && a === cueEl.a && cue.mode === 'audio';
  const want = soloCue || usesMedia(S.layers) || (prep && usesMedia(prep.layers)) || (xT < 1 && usesMedia(ghosts)) ? 1 : 0;
  a.volume = Math.max(0, Math.min(1, a.volume + (want ? 1 : -1) * dt * 2.5));
  if(!want && a.volume <= 0 && !a.paused) a.pause();
  if(want && a.paused && v && !v.paused){ a.currentTime = v.currentTime; a.play().catch(() => {}); } }
function cdTick(){ ytGuard(); const c = cdInfo(); E.setCountdown(c.str, TEXT_FONT); cdLast = { left: c.left, fade: c.fade }; try { cueTickLeft(c.left); } catch(_){} return cdLast; }
cdTick(); if(document.fonts && document.fonts.ready) document.fonts.ready.then(() => { E.cdStr = null; cdTick(); });
function setCdOffset(ms){ cdOffset = ms; renderLayers(); }
let cdTimer = null;
function cdStatus(){
  const now = new Date(Date.now() + cdOffset), c = cdInfo();
  const clock = `${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`;
  $('#cdStatus').innerHTML = (cdOffset ? `<b style="color:var(--red)">REHEARSAL</b> – the countdown thinks it is ${clock}. Press <b>Real time</b> before the show (a reload does it too).`
    : `Real time – it is ${clock}.`) + (c.left > 0 ? ` Midnight in ${c.str}.` : ' Happy new year is running.');
}
function openCdSheet(){ renderCdLines(); renderCue(); cueNeedSound(); cdStatus(); clearInterval(cdTimer); cdTimer = setInterval(cdStatus, 500); $('#cdSheet').hidden = false; }
function closeCdSheet(){ clearInterval(cdTimer); $('#cdSheet').hidden = true; }
function startRehearsal(hms){
  const [h, m, sec] = (hms || '23:59:30').split(':').map(v => +v || 0);
  const fake = new Date(); fake.setHours(h, m, sec, 0); setCdOffset(fake - Date.now()); $('#cdTime').value = `${pad2(h)}:${pad2(m)}:${pad2(sec)}`;
  cdStatus(); toast(`Rehearsal from ${pad2(h)}:${pad2(m)}:${pad2(sec)}`);
}
$('#cdForm').addEventListener('submit', e => { e.preventDefault(); startRehearsal($('#cdTime').value); });
$('#cdQuick').addEventListener('click', e => { const b = e.target.closest('[data-cdq]'); if(b) startRehearsal(b.dataset.cdq); });
$('#cdReal').addEventListener('click', () => { setCdOffset(0); cdStatus(); toast('Countdown on the real clock'); });
$('#cdClose').addEventListener('click', closeCdSheet);
$('#cdLines').addEventListener('click', e => { const b = e.target.closest('[data-cdl]'); if(b) setCdLines(+b.dataset.cdl); });
$('#cdX').addEventListener('input', e => { let v = +e.target.value; if(Math.abs(v - 50) <= 5){ v = 50; e.target.value = 50; } setCdX(v / 100); });   // snaps to the middle
$('#cdTouch').addEventListener('click', e => { const b = e.target.closest('[data-cdt]'); if(b) setCdTouch(b.dataset.cdt === '1'); });
$('#owlStyle').addEventListener('click', e => { const b = e.target.closest('[data-owl]'); if(b) setOwlStyle(+b.dataset.owl); });
$('#cdSheet').addEventListener('click', e => { if(e.target.id === 'cdSheet') closeCdSheet(); });
const secs = v => { v = String(v).trim(); const m = /^(\d+):(\d+(?:[.,]\d+)?)$/.exec(v); const n = m ? +m[1] * 60 + +m[2].replace(',', '.') : +calc(v); return Math.max(0, isFinite(n) ? n : 0); };   // 65, 1:05 or 60+5
$('#cueClip').addEventListener('change', e => { cue.id = e.target.value; cueSave(); cueNeedSound(); });
// a clip fetched without sound (or before sound existed): fetch its sound track now, quietly – the picture is already on the PC
function cueNeedSound(){ const h = ytHist.find(x => x.id === cue.id); if(h && !h.audio && bridge.status === 'online') bridge.json({ t: 'yt', url: 'https://youtu.be/' + h.id, sound: true, prep: true }); }
$('#cueMode').addEventListener('click', e => { const b = e.target.closest('[data-cuem]'); if(b){ cue.mode = b.dataset.cuem; cueSave(); } });
$('#cueLayer').addEventListener('change', e => { cue.layer = +e.target.value; cueSave(); });
$('#cueFrom').addEventListener('change', e => { cue.from = secs(e.target.value); cueSave(); });
$('#cueLead').addEventListener('change', e => { cue.lead = secs(e.target.value); cueSave(); });
$('#cueStop').addEventListener('click', () => { cueReset(); ytStop(); toast('Music stopped'); });
$('#cueTest').addEventListener('click', () => { if(!cue.id){ toast('Pick a song first'); return; } startRehearsal(cue.lead ? '23:59:' + pad2(Math.max(0, 50 - Math.ceil(cue.lead))) : '23:59:50'); });

// ── your own effects: paste or load a package made with Claude ──
function renderCustomList(){
  $('#cfxList').innerHTML = S.customFx.length ? S.customFx.map(d => `<div class="row cfx"><span>${esc(d.name)}${E.errors['u_' + d.id] ? ' <em class="bad">– error</em>' : ''}</span><span><button class="btn" data-save="${esc(d.id)}">Save file</button> <button class="btn" data-del="${esc(d.id)}">Remove</button></span></div>`).join('') : '<p class="note">No effects of your own yet.</p>';
}
function openCustomSheet(){ $('#cfxErr').textContent = ''; $('#cfxIn').value = ''; renderCustomList(); $('#customSheet').hidden = false; }
async function promptText(){ try { const r = await fetch('docs/make-an-effect-prompt.txt', { cache: 'no-cache' }); if(r.ok) return await r.text(); } catch(_){}
  return 'You are writing a new visual effect for LIGHTPAD (GLSL ES 3.0). Reply with only JSON: {"lightpad":1,"name":"…","selfrun":true,"knobs":{"size":"…"},"glsl":"vec3 fx(vec2 uv){ … }"}. The effect I want: '; }
$('#cfxPrompt').addEventListener('click', async () => { const t = await promptText();
  try { await navigator.clipboard.writeText(t); toast('Copied – paste it into Claude and describe your effect'); }
  catch(_){ $('#cfxIn').value = t; $('#cfxIn').select(); toast('Selected – copy with Ctrl+C'); } });
$('#cfxFileBtn').addEventListener('click', () => $('#cfxFile').click());
$('#cfxFile').addEventListener('change', async e => { const f = e.target.files && e.target.files[0]; if(f) $('#cfxIn').value = await f.text(); e.target.value = ''; });
$('#cfxAdd').addEventListener('click', () => {
  let def; try { def = parsePackage($('#cfxIn').value); } catch(err){ $('#cfxErr').textContent = err.message; return; }
  def.id = (def.name || 'fx').toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 20) + '_' + Date.now().toString(36).slice(-4);
  const fx = addCustomEffect(def); E.programs.delete(fx.id); delete E.errors[fx.id]; E.effectProgram(fx.id);
  if(E.errors[fx.id]){ removeCustomEffect(fx.id); E.programs.delete(fx.id);
    $('#cfxErr').textContent = 'The shader didn\'t compile – paste this back to Claude:\n' + E.errors[fx.id].slice(0, 600); delete E.errors[fx.id]; return; }
  S.customFx.push(def); if(fx.selfrun) SELFRUN.add(fx.id);
  const L = S.layers[S.sel]; L.fx = fx.id; L.on = true; L.f = { ...FDEF() };   // straight onto the selected layer
  S.cat = 'custom'; renderCats(); renderLayers(); renderFxGrid(); save(); $('#customSheet').hidden = true; toast(`"${def.name}" added`); });
$('#cfxList').addEventListener('click', e => {
  const sv = e.target.closest('[data-save]'); if(sv){ const d = S.customFx.find(x => x.id === sv.dataset.save); if(!d) return;   // a backup / something to share
    const blob = new Blob([JSON.stringify({ lightpad: 1, name: d.name, selfrun: d.selfrun, knobs: d.knobs, glsl: d.glsl }, null, 2)], { type: 'application/json' });
    const u = URL.createObjectURL(blob); const l = document.createElement('a'); l.href = u; l.download = d.name.replace(/[^\w\- ]+/g, '').trim() + '.json'; l.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); return; }
  const b = e.target.closest('[data-del]'); if(!b) return; const id = b.dataset.del;
  S.customFx = S.customFx.filter(d => d.id !== id); removeCustomEffect('u_' + id); S.layers.forEach(L => { if(L.fx === 'u_' + id) L.fx = null; });
  renderCustomList(); renderLayers(); renderFxGrid(); save(); });
$('#cfxClose').addEventListener('click', () => $('#customSheet').hidden = true);
$('#customSheet').addEventListener('click', e => { if(e.target.id === 'customSheet') $('#customSheet').hidden = true; });

const thumbs = {};
function makeThumbs(){
  const pal = S.palette.map(hexToRgb); const arr = new Float32Array(40); const vel = new Float32Array(20);
  [[.28, .4], [.6, .62], [.75, .3]].forEach(([x, y], i) => { arr[i * 4] = x; arr[i * 4 + 1] = y; arr[i * 4 + 2] = 1; arr[i * 4 + 3] = 1; vel[i * 2] = .5; });
  const rel = new Float32Array(20); for(let i = 0; i < 10; i++){ rel[i * 2] = i === 1 ? .35 : -1; rel[i * 2 + 1] = 1.5; }
  const st = { relArr: rel, time: 3.3, dt: 1 / 60, beat: .03, bar: .3, bpm: 124, beatCount: 7, touchArr: arr, velArr: vel, palette: pal,
    faders: { ...Object.fromEntries(FADERS.map(f => [f.k, f.d])), master: 1 }, cd: cdLast };
  const ids = EFFECTS.map(e => e.id); let i = 0;
  const step = () => { const t = performance.now(); while(i < ids.length && performance.now() - t < 10){ const id = ids[i++]; try { thumbs[id] = E.thumb(id, st); } catch(_){} }
    if(i < ids.length) setTimeout(step, 16); else { thumbs._pal = S.palette.join(); renderFxGrid(); } };
  step();
}

// ───────────────────────── stage bar ─────────────────────────
function renderStageBar(){
  $$('#mirror button').forEach(b => b.classList.toggle('on', +b.dataset.m === S.mirror));
  $('#latchBtn').classList.toggle('on', S.latch); $('#wrapBtn').classList.toggle('on', !!S.wrap); $('#hexBtn').classList.toggle('on', !!S.hexView);
}
$('#mirror').addEventListener('click', e => { const b = e.target.closest('button'); if(!b) return; S.mirror = +b.dataset.m; touches.mirror = S.mirror; renderStageBar(); save(); });
$('#wrapBtn').addEventListener('click', () => { S.wrap = !S.wrap; renderStageBar(); save(); toast(S.wrap ? 'Wrap: edges connect' : 'Wrap off'); });
$('#latchBtn').addEventListener('click', () => { S.latch = !S.latch; if(!S.latch) latchOff(); renderStageBar(); save(); });
$('#hexBtn').addEventListener('click', () => { S.hexView = !S.hexView; if(S.hexView) S.blockView = false; renderStageBar(); save(); });
function latchOff(){ releaseLatched(); if(auto) $('#autoBtn').click(); }   // Latch off clears everything, Auto's points too
function releaseLatched(){ touches.slots.forEach(s => { if(s.latched){ s.down = false; s.latched = false; s.anchor = null; } }); }
touches.listeners.push((type, s) => {
  if(type === 'up' && S.latch){ s.down = true; s.latched = true; s.anchor = [s.rx, s.ry]; }  // keep the look when you lift your finger (Auto takes these points over)
  if(type === 'down'){ s.anchor = null; touches.slots.forEach(o => { if(o !== s && o.latched && S.latch){ o.down = false; o.latched = false; } }); }   // old points keep their anchor so Auto keeps them moving while they fade
});

// focus mode: hide the dock so the stage gets the whole screen
function toggleFocus(){ document.body.classList.toggle('focus'); $('#focusBtn').classList.toggle('on', document.body.classList.contains('focus')); requestAnimationFrame(fitStage); }
$('#focusBtn').addEventListener('click', toggleFocus);
document.addEventListener('keydown', e => { if(!e.target.matches('input,select,textarea') && (e.key === 'f' || e.key === 'F')) toggleFocus(); });

// bump pads: hold for a full-frame LOW / MID / HIGH / white flash (keys Q W E R)
const bumps = [0, 0, 0, 0];
function setBump(i, on){ bumps[i] = on ? 1 : 0; const b = $(`#bumps [data-b="${i}"]`); if(b) b.classList.toggle('on', !!on); }
function bumpColor(){
  let c = [0, 0, 0]; bumps.forEach((on, i) => { if(!on) return; const col = i === 3 ? [1, 1, 1] : palNow[i]; c = c.map((v, k) => Math.max(v, col[k])); }); return c;
}
$('#bumps').addEventListener('pointerdown', e => { const b = e.target.closest('[data-b]'); if(!b) return; e.preventDefault(); b.setPointerCapture(e.pointerId); setBump(+b.dataset.b, true); });
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => $('#bumps').addEventListener(n, e => { const b = e.target.closest('[data-b]'); if(b) setBump(+b.dataset.b, false); }));
const BUMP_KEYS = { q: 0, w: 1, e: 2, r: 3 };
document.addEventListener('keydown', e => { if(e.repeat || e.target.matches('input,select,textarea')) return; const i = BUMP_KEYS[e.key.toLowerCase()]; if(i !== undefined) setBump(i, true); });
document.addEventListener('keyup', e => { const i = BUMP_KEYS[e.key.toLowerCase()]; if(i !== undefined) setBump(i, false); });

// gesture loop: record what your fingers do for N beats, then replay it in time on spare touch slots
const LOOP_SLOTS = [6, 7, 8, 9];
// a tablet's fingers live in slots 5-9, so they share four with Loop and Auto: while the tablet holds one (or it is still fading out), leave it alone
function tabletHas(i){ const s = touches.slots[i]; if(s.remoteFade && s.amt < .01) s.remoteFade = false; return !!(s.remote || s.remoteFade); }
const loop = { mode: 'off', beats: 4, start: 0, frames: [] };
function renderLoop(){
  const b = $('#loopBtn'); b.className = 'chip loop-' + loop.mode;
  b.textContent = loop.mode === 'rec' ? 'Recording…' : loop.mode === 'play' ? 'Loop ▶' : 'Loop';
  $('#loopLen').textContent = loop.beats + (loop.beats === 1 ? ' beat' : ' beats');
}
function loopStop(){ loop.mode = 'off'; LOOP_SLOTS.forEach(i => { if(tabletHas(i)) return; const s = touches.slots[i]; s.down = false; s.reserved = false; }); renderLoop(); }
// autopilot: 1–3 virtual fingers on smooth tempo-locked paths (shares the loop slots, so the two are exclusive)
let auto = false;
// one full trip around the path takes this many beats: higher = calmer
const AUTO_SPEEDS = [{ id: 'meget', name: 'Very calm', beats: 64, amp: .26 }, { id: 'rolig', name: 'Calm', beats: 32, amp: .3 }, { id: 'medium', name: 'Medium', beats: 16, amp: .34 }, { id: 'vild', name: 'Wild', beats: 8, amp: .38 }];
// Auto speed is a smooth slider now: one round takes 128 beats (far left) … 4 beats (far right); changes glide, the path never jumps
if(S.autoRate == null){ const old = { meget: .2, rolig: .4, medium: .6, vild: .8 }; S.autoRate = old[S.autoSpeed] ?? .4; }
const autoSecsFor = r => 64 * Math.pow(1 / 32, r);   // one round: 64 s (far left) … 2 s (far right) – plain seconds, the tempo has nothing to do with it
function autoName(r){ return r < .25 ? 'Very calm' : r < .5 ? 'Calm' : r < .7 ? 'Medium' : r < .85 ? 'Fast' : 'Wild'; }
function renderAutoSpd(){ $('#autoRate').value = S.autoRate; $('#autoRateV').textContent = autoName(S.autoRate); }
function renderSound(){ $('#sndIn').value = S.audioIn; $('#sndInV').textContent = Math.round((S.audioIn < .5 ? S.audioIn * 2 : 4 ** (S.audioIn * 2 - 1)) * 100) + '%';
  $('#sndFall').value = S.audioFall; $('#sndFallV').textContent = (.04 * 50 ** S.audioFall * 2.3).toFixed(1) + ' s'; }   // seconds until it is nearly gone
[['#sndIn', 'audioIn'], ['#sndFall', 'audioFall']].forEach(([q, k]) => { $(q).addEventListener('input', e => { S[k] = +e.target.value; renderSound(); save(); });
  $(q).addEventListener('change', () => { if(!audio.ok && S.out.remote === 'solo') toast('Start the microphone under Input to use this'); }); });
$('#autoRate').addEventListener('input', e => { S.autoRate = +e.target.value; renderAutoSpd(); save(); });
let autoPh = 0, autoLastB = null, autoR = null, autoLastT = 0;
$('#autoBtn').addEventListener('click', () => { auto = !auto; if(auto && loop.mode !== 'off') loopStop();
  LOOP_SLOTS.forEach(i => { if(tabletHas(i)) return; touches.slots[i].reserved = auto; if(!auto) touches.slots[i].down = false; }); $('#autoBtn').classList.toggle('on', auto); });
function autoTick(){
  if(!auto) return;
  // the phase is integrated, so moving the speed slider (or tapping a new tempo) changes the pace without a jump
  const tN = performance.now(), nowS = tN / 1000;
  if(autoR == null){ autoR = S.autoRate; autoPh = 0; }
  autoR += (S.autoRate - autoR) * (1 - Math.exp(-Math.max(0, tN - autoLastT) / 500)); autoLastT = tN;
  const dS = autoLastB == null ? 0 : nowS - autoLastB; autoLastB = nowS; autoPh += Math.min(Math.max(dS, 0), .1) / autoSecsFor(autoR);
  const b = autoPh, n = 1 + Math.round(S.faders.density * 2), amp = .24 + .16 * autoR;
  // Latch + Auto: Auto takes over the points your fingers left behind and moves them around where you put them.
  // Your fingers always win: while one is down, nothing moves; when you let go, Auto continues with the new points.
  // points that are latched, or were just let go and are still fading out, keep moving (even while a finger is down)
  const held = touches.slots.filter((s, i) => s.anchor && !tabletHas(i) && !LOOP_SLOTS.includes(i) && (s.latched || (!s.down && s.amt > .005)));
  const fingerDown = touches.slots.some((s, i) => s.down && !s.latched && !tabletHas(i) && !LOOP_SLOTS.includes(i));
  if(S.latch && (held.length || fingerDown)){
    LOOP_SLOTS.forEach(si => { if(!tabletHas(si)) touches.slots[si].down = false; });
    held.forEach(sl => { const k = touches.slots.indexOf(sl); const ph = b * Math.PI * 2 + k * 2.1, r = amp * .55;
      const px = Math.sin(ph * (1 + k * .25) + k), py = Math.sin(ph * (1.5 + k * .2) * .7 + k * 1.3);
      // the path is shifted so it starts exactly where your finger let go: no jump, it just slowly starts to drift from there
      if(sl.autoFor !== sl.anchor){ sl.autoFor = sl.anchor; sl.autoB0 = nowS; sl.autoP0 = [px, py]; }
      const e = Math.min(1, (nowS - sl.autoB0) / 1), ease = e * e * (3 - 2 * e);
      const bounce = v => 1 - Math.abs(1 - Math.abs(v) % 2), edge = v => S.wrap ? v - Math.floor(v) : bounce(v);   // Wrap: sideways through the edge; top/bottom always bounce   // Rundt: come in on the other side; else bounce back, never stick
      const x = edge(sl.anchor[0] + r * ease * (px - sl.autoP0[0])), y = bounce(sl.anchor[1] + r * .9 * ease * (py - sl.autoP0[1]));
      let dvx = x - sl.rx, dvy = y - sl.ry; if(S.wrap) dvx -= Math.round(dvx);   // crossing the edge is not a jump
      sl.vx = dvx * 60; sl.vy = dvy * 60; sl.rx = x; sl.ry = y; });
    return; }
  LOOP_SLOTS.forEach((si, k) => { if(tabletHas(si)) return; if(k >= n){ touches.slots[si].down = false; return; }
    const ph = b * Math.PI * 2 + k * 2.1;
    const x = .5 + amp * Math.sin(ph * (1 + k * .25) + k), y = .5 + amp * .9 * Math.sin(ph * (1.5 + k * .2) * .7 + k * 1.3);
    const sl = touches.slots[si]; const px = sl.rx, py = sl.ry; touches.inject(si, x, y, true);
    sl.vx = (x - px) * 60; sl.vy = (y - py) * 60; });
}
$('#loopBtn').addEventListener('click', () => {
  if(auto) $('#autoBtn').click();
  if(loop.mode === 'off'){ loop.mode = 'rec'; loop.frames = []; loop.start = tempo.beats(); LOOP_SLOTS.forEach(i => touches.slots[i].reserved = true); }
  else if(loop.mode === 'rec') loopPlay();
  else loopStop();
  renderLoop();
});
$('#loopLen').addEventListener('click', () => { const L = [1, 2, 4, 8, 16]; loop.beats = L[(L.indexOf(loop.beats) + 1) % L.length]; renderLoop(); });
function loopPlay(){ if(!loop.frames.some(f => f.p.length)){ loopStop(); toast('Nothing to loop – touch the screen while it records'); return; } loop.mode = 'play'; renderLoop(); }
function loopTick(){
  if(loop.mode === 'off') return;
  const b = tempo.beats();
  if(loop.mode === 'rec'){
    const rel = b - loop.start;
    if(rel >= loop.beats){ loopPlay(); return; }
    loop.frames.push({ b: rel, p: touches.slots.filter((s, i) => s.down && !LOOP_SLOTS.includes(i) && !s.latched).slice(0, LOOP_SLOTS.length).map(s => [s.rx, s.ry]) });
    return;
  }
  const ph = ((b - loop.start) % loop.beats + loop.beats) % loop.beats;
  // nearest recorded frame at or before this phase
  let lo = 0, hi = loop.frames.length - 1; while(lo < hi){ const m = (lo + hi + 1) >> 1; if(loop.frames[m].b <= ph) lo = m; else hi = m - 1; }
  const f = loop.frames[lo];
  LOOP_SLOTS.forEach((si, k) => { if(tabletHas(si)) return; const pt = f.p[k]; if(pt) touches.inject(si, pt[0], pt[1], true); else touches.slots[si].down = false; });
}

// scenes
let activeScene = -1;
// small picture of the stage for a scene button (taken when you save, or the first time a factory scene is played)
function sceneThumb(){ try { const c = document.createElement('canvas'); c.width = 96; c.height = 54; const x = c.getContext('2d');
  const ar = canvas.width / canvas.height, tw = ar > 96 / 54 ? canvas.height * 96 / 54 : canvas.width, th = ar > 96 / 54 ? canvas.height : canvas.width * 54 / 96;
  x.drawImage(canvas, (canvas.width - tw) / 2, (canvas.height - th) / 2, tw, th, 0, 0, 96, 54); return c.toDataURL('image/jpeg', .7); } catch(_){ return null; } }
let saving = false, faderFrom = null, faderTo = null, faderT = 1;
function renderScenes(){
  $('#scenes').innerHTML = '<div class="scgrid">' + S.scenes.map((sc, i) => `<button data-i="${i}" class="${sc ? 'has' : ''} ${sc && sc.thumb ? 'th' : ''} ${i === activeScene ? 'cur' : ''}" style="${sc ? `--sc:${sc.palette[1]};` : ''}${sc && sc.thumb ? `background-image:url(${sc.thumb})` : ''}" title="${sc ? esc(sc.name || 'Scene ' + (i + 1)) : 'Empty'}${i < 8 ? ' · key ' + (i + 1) : ' · Shift+' + (i - 7)}">${i + 1}</button>`).join('') + `</div><button class="store">${saving ? 'Pick' : 'Save'}</button>`;
  $('#scenes').classList.toggle('saving', saving);
}
// scene fade slider: 0 = cut, then 0.1 s … 10 s (log scale)
function fadeToPos(s){ return s <= 0 ? 0 : Math.min(1, Math.max(.03, Math.log(s / .1) / Math.log(100))); }
function posToFade(v){ return v < .03 ? 0 : +(0.1 * Math.pow(100, v)).toFixed(v < .5 ? 2 : 1); }
function renderSceneFade(){ $('#scFade').value = fadeToPos(sceneFadeSec()); const s = sceneFadeSec(); $('#scFadeV').textContent = s <= 0 ? 'Cut' : s < 1 ? s.toFixed(1) + ' s' : (s < 10 ? s.toFixed(1) : Math.round(s)) + ' s'; $('#scFadeW').classList.toggle('on', s > 0); }
$('#scFade').addEventListener('input', e => { S.sceneFade = posToFade(+e.target.value); renderSceneFade(); save(); });
$('#scFadeV').addEventListener('click', () => { S.sceneFade = sceneFadeSec() > 0 ? 0 : (S.lastSceneFade || 1); if(S.sceneFade) S.lastSceneFade = S.sceneFade; renderSceneFade(); save(); });
$('#scFade').addEventListener('change', () => { if(sceneFadeSec() > 0) S.lastSceneFade = S.sceneFade; save(); });
renderSceneFade();
// Hold colour: scenes change effects but keep the colours you have now; switching it off fades to the active scene's own colours
function renderHoldColour(){ $('#holdCol').classList.toggle('on', !!S.holdColour); }
$('#holdCol').addEventListener('click', () => { S.holdColour = !S.holdColour; renderHoldColour();
  const sc = activeScene >= 0 && S.scenes[activeScene];
  if(!S.holdColour && sc && sc.palette.join() !== S.palette.join()) setPalette(sc.palette, sc.palIdx, Math.max(600, sceneFadeSec() * 1000));
  toast(S.holdColour ? 'Hold colour – scenes keep these colours' : 'Scenes bring their own colours again'); save(); });
renderHoldColour();
$('#scenes').addEventListener('click', e => { const b = e.target.closest('button'); if(!b) return;
  if(b.classList.contains('store')){ saving = !saving; renderScenes(); return; }
  const i = +b.dataset.i;
  if(saving){ const name = S.layers.filter(l => l.fx).slice(0, 2).map(l => fxName(l.fx)).join(' + ') || 'Scene ' + (i + 1);
    S.scenes[i] = JSON.parse(JSON.stringify({ name, layers: S.layers, faders: S.faders, mirror: S.mirror, palette: S.palette, palIdx: S.palIdx })); saving = false; toast(`${i + 1}: ${name} saved`);
    activeScene = i; if(envV > .3) S.scenes[i].thumb = sceneThumb(); }
  else if(S.scenes[i]){ recallScene(S.scenes[i]); activeScene = i; toast(S.scenes[i].name || `Scene ${i + 1}`); }
  renderScenes(); save(); });
// scene fade: the old scene keeps running as "ghost" layers and fades out while the new one fades in
let ghosts = null, xT = 1, xDur = 1, hexMix = 0;
function sceneFadeSec(){ return Math.max(0, +S.sceneFade || 0); }
function recallScene(sc){
  const idx = S.scenes.indexOf(sc); if(idx >= 0){ activeScene = idx; setTimeout(renderScenes, 0); }
  const fs = OUTPUT_ONLY ? 0 : sceneFadeSec();
  if(fs > .05){ ghosts = JSON.parse(JSON.stringify(S.layers)); E.beginGhosts(ghosts.length); xT = 0; xDur = fs; }
  else if(ghosts){ ghosts = null; xT = 1; E.endGhosts(); }
  S.layers = JSON.parse(JSON.stringify(sc.layers));
  // each layer brings its own faders, so they are set at once (no slide = no sideways jump); only Trails fades over
  const selF = (S.layers[S.sel] && S.layers[S.sel].f) || sc.faders; PER.forEach(k => { S.faders[k] = selF[k] ?? S.faders[k]; }); selShown = S.layers[S.sel];
  faderFrom = { ...S.faders }; faderTo = { ...S.faders }; faderT = S.palFade > 0 ? 0 : 1; if(faderT >= 1) Object.assign(S.faders, faderTo);
  S.mirror = sc.mirror; touches.mirror = S.mirror;
  if(!S.holdColour) setPalette(sc.palette, sc.palIdx, fs > .05 ? fs * 1000 : undefined);   // Hold colour: keep today's colours while jumping through scenes
  renderLayers(); renderFxGrid(); renderStageBar(); FADERS.forEach(f => updateFader(f.k));
}

// ───────────────────────── tempo + top bar ─────────────────────────
function setFollow(on){ S.resBpm = !!on; renderFollow(); save(); if(rz && page === 'resolume') rz.refresh(); }
function renderFollow(){ tempo.locked = !!S.resBpm && !OUTPUT_ONLY;   /* the output view takes the BPM it is sent */ $('#tempo').classList.toggle('res', !!S.resBpm); $('#bpmTxt').textContent = S.resBpm ? 'RESOLUME' : 'BPM'; }
$('#tempo').addEventListener('pointerdown', e => { const b = e.target.closest('[data-t]'); if(!b) return; e.preventDefault();
  const t = b.dataset.t;
  if(t === 'tap'){ tempo.tap(); b.classList.add('flash'); setTimeout(() => b.classList.remove('flash'), 90); }
  else if(t === 'sync') tempo.sync();
  else if(S.resBpm && (t === 'half' || t === 'double')) toast('The BPM comes from Resolume – turn it off on the Resolume page');
  else if(t === 'half') tempo.half();
  else if(t === 'double') tempo.double();
  else if(t === 'nudge-') tempo.nudge(15);
  else if(t === 'nudge+') tempo.nudge(-15);
  if(S.out.remote === 'send' && (t === 'tap' || t === 'sync')) bridge.relay({ sync: true });
  S.tempo.bpm = tempo.bpm; save(); });
document.addEventListener('keydown', e => {
  if(e.target.matches('input,select,textarea')) return;
  if(e.code === 'Space'){ e.preventDefault(); tempo.tap(); S.tempo.bpm = tempo.bpm; }
  if(e.key === 'b' || e.key === 'B') toggleBlackout();
  if(e.key === '?'){ help.hidden = false; }
  const dk = /^Digit([1-8])$/.exec(e.code); if(dk && !e.ctrlKey && !e.metaKey && !e.altKey){ const i = +dk[1] - 1 + (e.shiftKey ? 8 : 0); if(S.scenes[i]){ recallScene(S.scenes[i]); toast(S.scenes[i].name || `Scene ${i + 1}`); } }
});
let blackout = false;
// Live / Preview: in preview you play and adjust on the screen, but nothing goes out (DMX, NDI and the ?output view get black)
let live = true;
function setLive(v){ live = v; const b = $('#liveBtn'); b.classList.toggle('on', live); b.classList.toggle('prev', !live); b.textContent = live ? 'Live' : 'Preview';
  document.body.classList.toggle('preview', !live); toast(live ? 'Live – output fades in' : 'Preview – output fades out, adjust in peace'); }
$('#liveBtn').addEventListener('click', () => setLive(!live));
// ── Prep (preview / program): what's live keeps going out while you build the next look on the big screen; GO fades it over ──
let prep = null, watchLive = false, lastSt = null;
const cp = v => v && v.slice ? v.slice() : v;
function startPrep(){ if(OUTPUT_ONLY || !lastSt) return;
  const s = lastSt; prep = { layers: JSON.parse(JSON.stringify(S.layers)), faders: { ...s.faders }, palette: palNow.map(c => c.slice()), palHex: S.palette.slice(), palIdx: S.palIdx, mirror: S.mirror,
    touch: { touchArr: cp(s.touchArr), relArr: cp(s.relArr), velArr: s.velArr ? new Float32Array(s.velArr.length) : s.velArr, touchLocal: cp(s.touchLocal), touchRemote: cp(s.touchRemote),
      touchArrRaw: cp(s.touchArrRaw), relArrRaw: cp(s.relArrRaw), velArrRaw: s.velArrRaw ? new Float32Array(s.velArrRaw.length) : s.velArrRaw, touchLocalRaw: cp(s.touchLocalRaw), touchRemoteRaw: cp(s.touchRemoteRaw), touchDown: cp(s.touchDown), anyDown: s.anyDown, env: s.env } };
  if(ghosts){ ghosts = null; xT = 1; E.endGhosts(); }
  E.editToProg(S.layers.length); watchLive = false; renderPrep(); toast('Prep – build the next look here; live keeps running (bottom right). Press GO to send it'); }
function goPrep(){ if(!prep) return; const fs = Math.max(.3, sceneFadeSec());
  ghosts = prep.layers; E.progToGhosts(ghosts.length); xT = 0; xDur = fs;   // the old live look keeps running while it fades out
  (E.lfb || []).forEach((T, i) => { if(T && i < 100) T.dirty = true; });   // the new look's trails start empty – its preview trails were full strength and flashed
  palFrom = prep.palette; palTo = S.palette.map(hexToRgb); palT = 0; palDur = fs * 1000; palNow = palFrom.map(c => c.slice());
  prep = null; watchLive = false; renderPrep(); toast('GO'); }
function cancelPrep(){ if(!prep) return;   // throw the changes away: back to what is live
  S.layers = prep.layers; S.mirror = prep.mirror; touches.mirror = S.mirror; S.palette = prep.palHex; S.palIdx = prep.palIdx; palNow = prep.palette; palT = 1;
  E.progToGhosts(S.layers.length); E.endGhosts(); E.editToProg(0);
  prep = null; watchLive = false; renderPrep(); renderLayers(); renderFxGrid(); renderStageBar(); renderColour(); updateAccent(); save(); toast('Prep cancelled'); }
function renderPrep(){ const on = !!prep; $('#prepBtn').hidden = on; $('#goBtn').hidden = !on; $('#watchBtn').hidden = !on; $('#prepX').hidden = !on;
  $('#watchBtn').classList.toggle('on', watchLive); document.body.classList.toggle('prep', on && !watchLive); document.body.classList.toggle('watchlive', on && watchLive); }
$('#prepBtn').addEventListener('click', startPrep);
$('#goBtn').addEventListener('click', goPrep);
$('#prepX').addEventListener('click', cancelPrep);
$('#watchBtn').addEventListener('click', () => { watchLive = !watchLive; renderPrep(); });
document.addEventListener('keydown', e => { if(e.target.matches('input,select,textarea')) return;
  if(e.key === 'p' || e.key === 'P'){ prep ? goPrep() : startPrep(); }
  else if(e.key === 'Escape' && prep) cancelPrep(); });
document.addEventListener('keydown', e => { if(!e.target.matches('input,select,textarea') && (e.key === 'o' || e.key === 'O')) setLive(!live); });
function toggleBlackout(){ blackout = !blackout; $('#boBtn').classList.toggle('on', blackout); if(!OUTPUT_ONLY) toast(blackout ? 'Blackout – output fades to black (you still see it here)' : 'Output fades back in'); }
// Live/Preview and Blackout fade the OUTPUT (NDI, DMX, output window) over Out fade time – your own screen keeps showing everything
let outLevel = 1;
function stepOutLevel(dt, deskBo){ const want = live && !blackout && !deskBo ? 1 : 0; const t = +S.out.fade || 0;
  outLevel = t <= 0 ? want : want > outLevel ? Math.min(want, outLevel + dt / t) : Math.max(want, outLevel - dt / t);
  document.body.classList.toggle('outdark', outLevel < .999 && !OUTPUT_ONLY); return outLevel * outLevel * (3 - 2 * outLevel); }
$('#boBtn').addEventListener('click', toggleBlackout);
const help = $('#help');
$('#helpBtn').addEventListener('click', () => { help.hidden = false; $('#helpClose').focus(); });
$('#helpClose').addEventListener('click', () => { help.hidden = true; try { localStorage.setItem('lightpad.helped', '1'); } catch(_){} });
help.addEventListener('click', e => { if(e.target === help) $('#helpClose').click(); });
document.addEventListener('keydown', e => { if(e.key === 'Escape' && !help.hidden) $('#helpClose').click(); });
try { if(!localStorage.getItem('lightpad.helped') && !OUTPUT_ONLY) help.hidden = false; } catch(_){}
$('#fsBtn').addEventListener('click', () => { const d = document; try { if(!d.fullscreenElement) d.documentElement.requestFullscreen(); else d.exitFullscreen(); } catch(_){ toast('Full screen is blocked here'); } });

// ───────────────────────── COLOUR page ─────────────────────────
function allPalettes(){ return [...PALETTES, ...S.customPals]; }
function renderColour(){
  $('#palnow').innerHTML = ['LOW', 'MID', 'HIGH'].map((n, i) => `<div style="background:${S.palette[i]}">${n}</div>`).join('');
  $('#palgrid').innerHTML = allPalettes().map((p, i) => `<button class="palbtn ${i === S.palIdx ? 'on' : ''}" data-i="${i}"><div class="st">${p.c.map(c => `<i style="background:${c}"></i>`).join('')}</div><b>${esc(p.name)}</b>${i >= PALETTES.length ? `<span class="del" data-del="${i - PALETTES.length}" role="button" aria-label="Slet palette">×</span>` : ''}</button>`).join('');
  if(!$('#paled').dataset.built) buildPalEditor();
  syncPalEditor();
  $('#palFade').value = S.palFade; $('#palFadeV').textContent = (S.palFade / 1000).toFixed(2) + ' s';
}
$('#qpPals').addEventListener('click', e => { const b = e.target.closest('[data-qp]'); if(b) setPalette(allPalettes()[+b.dataset.qp].c, +b.dataset.qp); });
document.querySelectorAll('[data-qc]').forEach(inp => inp.addEventListener('input', () => { const p = S.palette.slice(); p[+inp.dataset.qc] = inp.value; setPalette(p, -1, 80); }));
$('#qpHue').addEventListener('input', e => { if(!qpBase) qpBase = S.palette.slice(); const d = +e.target.value;
  const rot = qpBase.map(hx => { const [h, s, v] = rgbToHsv(hexToRgb(hx)); return rgbToHex(hsvToRgb([((h + d) % 1 + 1) % 1, s, v])); });
  qpRot = rot.join(); setPalette(rot, -1, 60); });
$('#qpHue').addEventListener('dblclick', () => { if(qpBase){ qpRot = qpBase.join(); setPalette(qpBase, -1, 300); $('#qpHue').value = 0; } });
renderQuickPal();
$('#palgrid').addEventListener('click', e => { const d = e.target.closest('[data-del]');
  if(d){ e.stopPropagation(); S.customPals.splice(+d.dataset.del, 1); if(S.palIdx >= PALETTES.length) S.palIdx = -1; save(); renderColour(); return; }
  const b = e.target.closest('.palbtn'); if(!b) return; const i = +b.dataset.i; setPalette(allPalettes()[i].c, i); });
function buildPalEditor(){
  $('#paled').dataset.built = 1;
  $('#paled').innerHTML = ['LOW', 'MID', 'HIGH'].map((n, i) => `<div class="pcol" data-i="${i}"><div class="sw">${n}</div>
    <input type="range" min="0" max="1" step=".001" data-c="h" aria-label="${n} farvetone">
    <input type="range" min="0" max="1" step=".001" data-c="s" aria-label="${n} saturation">
    <input type="range" min="0" max="1" step=".001" data-c="v" aria-label="${n} lysstyrke">
    <input type="text" data-c="hex" maxlength="7" aria-label="${n} hex"></div>`).join('');
  $('#paled').addEventListener('input', e => {
    const col = e.target.closest('.pcol'); if(!col) return; const i = +col.dataset.i;
    let hex;
    if(e.target.dataset.c === 'hex'){ if(!/^#?[0-9a-f]{6}$/i.test(e.target.value)) return; hex = '#' + e.target.value.replace('#', ''); }
    else { const [h, s, v] = ['h', 's', 'v'].map(k => +col.querySelector(`[data-c=${k}]`).value); hex = rgbToHex(hsvToRgb([h, s, v])); }
    const p = S.palette.slice(); p[i] = hex; S.palette = p; S.palIdx = -1;
    palNow = p.map(hexToRgb); palTo = palNow; palT = 1; updateAccent(); save();
    $('#palnow').children[i].style.background = hex; col.querySelector('.sw').style.background = hex;
    if(e.target.dataset.c !== 'hex') col.querySelector('[data-c=hex]').value = hex; else syncPalEditor(i);
    $$('.palbtn').forEach(b => b.classList.remove('on'));
  });
}
function syncPalEditor(only){
  $$('.pcol').forEach(col => { const i = +col.dataset.i; if(only !== undefined && only !== i) return; const hex = S.palette[i]; const [h, s, v] = rgbToHsv(hexToRgb(hex));
    col.querySelector('.sw').style.background = hex;
    const H = col.querySelector('[data-c=h]'), Sa = col.querySelector('[data-c=s]'), V = col.querySelector('[data-c=v]');
    H.value = h; Sa.value = s; V.value = v;
    H.style.background = 'linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)';
    Sa.style.background = `linear-gradient(90deg,${rgbToHex(hsvToRgb([h, 0, v]))},${rgbToHex(hsvToRgb([h, 1, v]))})`;
    V.style.background = `linear-gradient(90deg,#000,${rgbToHex(hsvToRgb([h, s, 1]))})`;
    if(document.activeElement !== col.querySelector('[data-c=hex]')) col.querySelector('[data-c=hex]').value = hex; });
}
$('#palFade').addEventListener('input', e => { S.palFade = +e.target.value; $('#palFadeV').textContent = (S.palFade / 1000).toFixed(2) + ' s'; save(); });
// palette from a photo/logo: dark, mid and bright colours by luminance, weighted towards saturated pixels
$('#palImg').addEventListener('change', e => {
  const f = e.target.files && e.target.files[0]; if(!f) return;
  const img = new Image(); const url = URL.createObjectURL(f);
  img.onload = () => {
    const c = document.createElement('canvas'); const k = 64 / Math.max(img.width, img.height); c.width = Math.max(1, img.width * k | 0); c.height = Math.max(1, img.height * k | 0);
    const x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height); const d = x.getImageData(0, 0, c.width, c.height).data; URL.revokeObjectURL(url);
    const px = []; for(let i = 0; i < d.length; i += 4){ if(d[i + 3] < 128) continue; const rgb = [d[i] / 255, d[i + 1] / 255, d[i + 2] / 255]; const [, sat, val] = rgbToHsv(rgb); px.push({ rgb, l: .2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2], w: .15 + sat * val }); }
    if(px.length < 3){ toast('Could not read the image'); return; }
    px.sort((a, b) => a.l - b.l);
    const band = (lo, hi) => { const part = px.slice(Math.floor(px.length * lo), Math.max(Math.floor(px.length * lo) + 1, Math.floor(px.length * hi))); let t = 0; const m = [0, 0, 0];
      part.forEach(p => { const w = p.w * p.w; t += w; p.rgb.forEach((v, j) => m[j] += v * w); }); return m.map(v => v / Math.max(t, 1e-6)); };
    let low = band(.02, .3), mid = band(.4, .75), high = band(.85, 1);
    // stretch so LOW is deep and HIGH is bright – a palette needs range to read as light
    const scale = (c, to) => { const mx = Math.max(...c, 1e-4); return c.map(v => Math.min(1, v / mx * to)); };
    low = scale(low, .25); mid = scale(mid, 1); high = high.map(v => Math.min(1, v * .6 + .4 * Math.max(...high)));
    setPalette([low, mid, high].map(rgbToHex), -1); toast('Palette from image');
  };
  img.onerror = () => toast('Could not read the image'); img.src = url; e.target.value = '';
});
$('#palRev').addEventListener('click', () => setPalette(S.palette.slice().reverse()));
$('#palSave').addEventListener('click', () => { S.customPals.push({ name: 'Custom ' + (S.customPals.length + 1), c: S.palette.slice() }); S.palIdx = allPalettes().length - 1; save(); renderColour(); toast('Palette saved'); });

// ───────────────────────── forms helper ─────────────────────────
// fields: [label, path, type, opts]
function field(label, path, type = 'number', opts = {}){
  const v = getPath(path);
  if(type === 'toggle') return `<label class="tog"><input type="checkbox" data-p="${path}" ${v ? 'checked' : ''}>${label}</label>`;
  if(type === 'select') return `<label class="fld"><span>${label}</span><select data-p="${path}">${opts.options.map(o => { const [val, name] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(name)}</option>`; }).join('')}</select></label>`;
  if(type === 'range') return `<label class="fld"><span>${label}</span><input type="range" data-p="${path}" min="${opts.min}" max="${opts.max}" step="${opts.step || 1}" value="${v}"><output>${opts.fmt ? opts.fmt(v) : v}</output></label>`;
  // number fields take maths too: "1440/2", "1080*2", "(1920-40)/3" – worked out when you press Enter or leave the field
  if(type === 'number') return `<label class="fld"><span>${label}</span><input type="text" data-p="${path}" data-calc="1" value="${esc(v)}" ${opts.min !== undefined ? `data-min="${opts.min}"` : ''} ${opts.max !== undefined ? `data-max="${opts.max}"` : ''} inputmode="decimal" autocomplete="off" title="You can type a calculation, e.g. 1440/2"></label>`;
  return `<label class="fld"><span>${label}</span><input type="${type}" data-p="${path}" value="${esc(v)}" ${opts.min !== undefined ? `min="${opts.min}"` : ''} ${opts.max !== undefined ? `max="${opts.max}"` : ''} inputmode="text"></label>`;
}
// safe little calculator: only numbers, + − × ÷ and brackets
function calc(s){ s = String(s).replace(/,/g, '.').replace(/[x×]/gi, '*').replace(/÷/g, '/').replace(/−/g, '-').trim();
  if(!s || !/^[\d.+\-*/()\s]+$/.test(s)) return null;
  try { const r = Function('"use strict"; return (' + s + ')')(); return Number.isFinite(r) ? r : null; } catch(_){ return null; } }
function getPath(p){ return p.split('.').reduce((o, k) => o == null ? o : o[k], S); }
function setPath(p, v){ const ks = p.split('.'); const last = ks.pop(); const o = ks.reduce((o, k) => o[k], S); o[last] = v; }
function bindForm(root, onChange, fmts = {}){
  const h = e => { const el = e.target.closest('[data-p]'); if(!el) return; const p = el.dataset.p; let v;
    if(el.dataset.calc){ const plain = /^\s*-?\d+(\.\d+)?\s*$/.test(el.value);
      if(e.type === 'input' && !plain) return;   // a calculation in progress: wait for Enter / leaving the field
      v = calc(el.value); if(v == null){ if(e.type === 'change'){ el.value = getPath(p); toast('Could not work that out'); } return; }
      v = Math.round(v); if(el.dataset.min !== undefined) v = Math.max(+el.dataset.min, v); if(el.dataset.max !== undefined) v = Math.min(+el.dataset.max, v);
      if(e.type === 'change') el.value = v; }
    else if(el.type === 'checkbox') v = el.checked; else if(el.type === 'number' || el.type === 'range') { v = +el.value; if(isNaN(v)) return; } else v = el.value;
    if(el.tagName === 'SELECT' && /^-?\d+(\.\d+)?$/.test(el.value) && typeof getPath(p) === 'number') v = +el.value;
    setPath(p, v); if(el.type === 'range' && el.nextElementSibling) el.nextElementSibling.textContent = fmts[p] ? fmts[p](v) : v;
    save(); onChange && onChange(p, v, e.type); };
  root.addEventListener('input', h); root.addEventListener('change', h);
}

// ───────────────────────── PATCH page ─────────────────────────
function renderPatch(){
  const px = 'patch.pixels';
  $('#pxCard').innerHTML = `<h3>LED-pixels <span>${field('Active', px + '.enabled', 'toggle')}</span></h3>
    <p class="note">The grid from Output (${S.out.cols} × ${S.out.rows}) is sent as pixels. A pixel is never split across two universes.</p>
    <div class="row">${field('Start universe', px + '.universe', 'number', { min: 0, max: 32767 })}${field('Start address', px + '.address', 'number', { min: 1, max: 512 })}
    ${field('Colour order', px + '.order', 'select', { options: PIXEL_ORDERS })}${field('Wiring', px + '.layout', 'select', { options: LAYOUTS.map(l => [l.id, l.name]) })}</div>
    <div class="row">${field('Start at the bottom', px + '.flipY', 'toggle')}${field('Gamma 2.2 (LED-tape)', px + '.gamma', 'toggle')}
    ${field('Level', px + '.level', 'range', { min: 0, max: 1, step: .01, fmt: v => Math.round(v * 100) + '%' })}</div>
    <div class="sum" id="pxSum"></div>`;
  $('#fixCards').innerHTML = ['high', 'mid', 'low'].map((k, i) => { const p = `patch.fixtures.${k}`; const col = S.palette[2 - i];
    return `<div class="card"><h3><span style="display:flex;align-items:center;gap:8px"><i style="width:18px;height:18px;border-radius:5px;background:${col};display:inline-block"></i>${k.toUpperCase()}</span>${field('Active', p + '.enabled', 'toggle')}</h3>
    <div class="grid2">${field('Universe', p + '.universe', 'number', { min: 0 })}${field('Address', p + '.address', 'number', { min: 1, max: 512 })}</div>
    <div class="row" style="margin-top:10px">${field('Profile', p + '.profile', 'select', { options: Object.keys(PROFILES).map(k => [k, `${k} (${PROFILES[k]} ch)`]) })}</div></div>`; }).join('');
  renderGroups(); pxSummary(); fillMonU();
}
const newGroup = n => ({ name: 'Gruppe ' + n, enabled: true, x: 0, y: 0, w: 100, h: 10, cols: 60, rows: 1, universe: 20 + n, address: 1, order: 'RGB', layout: 'rows', flipY: false, gamma: false, level: 1 });
function renderGroups(){
  const el = $('#grpCards'); if(!el) return;
  el.innerHTML = S.patch.groups.map((g, i) => { const p = `patch.groups.${i}`; const sm = groupSummary(g, [g.cols, g.rows]);
    return `<div class="card grp"><h3><input class="gname" data-p="${p}.name" value="${esc(g.name)}" aria-label="Name">${field('Active', p + '.enabled', 'toggle')}</h3>
    <p class="note">Area of the picture in percent (from the top left corner):</p>
    <div class="row">${field('X %', p + '.x', 'number', { min: 0, max: 100 })}${field('Y %', p + '.y', 'number', { min: 0, max: 100 })}${field('Width %', p + '.w', 'number', { min: 1, max: 100 })}${field('Height %', p + '.h', 'number', { min: 1, max: 100 })}</div>
    <div class="row" style="margin-top:8px">${field('Columns', p + '.cols', 'number', { min: 1, max: 512 })}${field('Rows', p + '.rows', 'number', { min: 1, max: 512 })}${field('Universe', p + '.universe', 'number', { min: 0 })}${field('Address', p + '.address', 'number', { min: 1, max: 512 })}</div>
    <div class="row" style="margin-top:8px">${field('Colour order', p + '.order', 'select', { options: PIXEL_ORDERS })}${field('Wiring', p + '.layout', 'select', { options: LAYOUTS.map(l => [l.id, l.name]) })}${field('Gamma', p + '.gamma', 'toggle')}</div>
    <div class="row" style="margin-top:8px;justify-content:space-between;align-items:center"><span class="note" style="margin:0">${sm.pixels} px · univers ${sm.firstUniverse}–${sm.lastUniverse}</span><button class="btn small" data-delgrp="${i}">Slet gruppe</button></div></div>`; }).join('');
}
document.addEventListener('click', e => {
  if(e.target.closest('#addGrp')){ S.patch.groups.push(newGroup(S.patch.groups.length + 1)); save(); renderGroups(); }
  const d = e.target.closest('[data-delgrp]'); if(d){ S.patch.groups.splice(+d.dataset.delgrp, 1); save(); renderGroups(); }
});
function liveGroups(){ return S.patch.groups.filter(g => g.enabled).map(g => ({ x: clamp(g.x / 100), y: clamp(g.y / 100), w: clamp(g.w / 100, .001, 1), h: clamp(g.h / 100, .001, 1), cols: g.cols, rows: g.rows })); }
function pxSummary(){
  const s = universeSummary(S.patch, [S.out.cols, S.out.rows]); const el = $('#pxSum'); if(!el) return;
  const warn = S.out.proto === 'sacn' && sacnZeroUsed();
  el.textContent = (S.patch.pixels.enabled
    ? `${s.pixels} pixels · ${s.channels} kanaler · ${s.perUniverse} pixels pr. univers · univers ${s.firstUniverse}–${s.lastUniverse} (${s.universes} stk)`
    : 'Pixel output is off');
  if(warn){ const w = document.createElement('div'); w.className = 'warnrow'; w.innerHTML = '⚠ sACN starts at universe 1 – universe 0 is not sent. <button class="btn small" id="sacnFix">Move everything up 1 universe</button>'; el.appendChild(w); }
}
document.addEventListener('click', e => { if(!e.target.closest('#sacnFix')) return;
  const P = S.patch; P.pixels.universe = +P.pixels.universe + 1; P.groups.forEach(g => g.universe = +g.universe + 1); Object.values(P.fixtures).forEach(f => f.universe = +f.universe + 1);
  save(); renderPatch(); toast('All universes moved up 1'); });
function sacnZeroUsed(){ const P = S.patch; return (P.pixels.enabled && +P.pixels.universe === 0) || P.groups.some(g => g.enabled && +g.universe === 0)
  || Object.values(P.fixtures).some(f => f.enabled && +f.universe === 0); }
function fillMonU(){
  const us = [...lastUniverses.keys()].sort((a, b) => a - b); const sel = $('#monU'); const cur = +sel.value;
  sel.innerHTML = us.length ? us.map(u => `<option ${u === cur ? 'selected' : ''}>${u}</option>`).join('') : '<option>–</option>';
}
bindForm($('#page-patch'), (p, v, type) => { pxSummary(); fillMonU(); if(p.startsWith('patch.groups') && type === 'change' && !p.endsWith('.name')) renderGroups(); });

// ───────────────────────── OUTPUT page ─────────────────────────
const RES = [[640, 360], [960, 540], [1280, 720], [1920, 1080], [1024, 1024], [1080, 1920], [1440, 216], [2880, 432], [1920, 288], [3840, 576]];
const GRIDS = [[1, 1, 'Wash (1 pixel)'], [8, 8, '8 × 8'], [16, 9, '16 × 9'], [32, 18, '32 × 18'], [64, 36, '64 × 36'], [96, 54, '96 × 54'], [170, 1, 'One tape (170)']];
function renderOutput(){
  $('#outCard').innerHTML = `<h3>Picture and grid</h3>
    <div class="row">${field('Resolution', 'out.res', 'select', { options: [...RES.map(r => [r.join('x'), `${r[0]} × ${r[1]}${r[0] / r[1] >= 2.6 ? ' (wide)' : ''}`]), ['custom', 'Custom…']] })}
      ${field('Width px', 'out.cw', 'number', { min: 16, max: 8192 })}${field('Height px', 'out.ch', 'number', { min: 16, max: 8192 })}</div>
    <p class="note" style="margin-top:6px">Custom resolution: type width and height (e.g. 2880 × 432 for a 1440 × 216 LED strip at double resolution). Wide formats automatically get a layout with the stage across the whole top.</p>
    <div class="row" style="margin-top:10px">${field('Columns', 'out.cols', 'number', { min: 1, max: 512 })}${field('Rows', 'out.rows', 'number', { min: 1, max: 512 })}
      ${field('Gridpreset', 'out.gridPreset', 'select', { options: [['', 'Pick…'], ...GRIDS.map(g => [g[0] + 'x' + g[1], g[2]])] })}</div>
    <div class="row" style="margin-top:10px">${field('Test pattern', 'out.test', 'toggle')}${field('Show LED blocks on stage', 'blockView', 'toggle')}${field('Hexagons', 'hexView', 'toggle')}${field('Hexagons across', 'hexCells', 'range', { min: 4, max: 80, step: 1 })}
      ${field('Gap in block view', 'out.gap', 'range', { min: 0, max: .3, step: .01, fmt: v => Math.round(v * 100) + '%' })}</div>
    <div class="row" style="margin-top:10px"><button class="btn" id="outWin">Open clean output window</button></div>
    <p class="note" style="margin-top:10px"><b>NDI via OBS:</b> add a <em>Browser Source</em> with <code>http://localhost:8090/?output</code> (same resolution as here) and send it with OBS' NDI output to grandMA3 or a media server. The view mirrors everything you play here, via the bridge. Without the bridge: use the output window and <em>Window Capture</em>.</p>`;
  S.out.res = RES.some(r => r[0] === S.out.w && r[1] === S.out.h) ? S.out.w + 'x' + S.out.h : 'custom'; $('#outCard [data-p="out.res"]').value = S.out.res;
  S.out.cw = S.out.w; S.out.ch = S.out.h; $('#outCard [data-p="out.cw"]').value = S.out.w; $('#outCard [data-p="out.ch"]').value = S.out.h;
  $('#bridgeCard').innerHTML = `<h3>Bridge (Art-Net / sACN) <span class="pill ${bridge.status === 'online' ? 'online' : bridge.status === 'connecting' ? 'wait' : ''}" id="bStat"><i></i><em>${esc(bridge.status)}</em></span></h3>
    <p class="note">The browser can't send UDP by itself. Start the small bridge on the computer – it sends to your fixtures and takes in your desk.</p>
    <div class="row">${field('Connect', 'out.bridgeOn', 'toggle')}${field('Bridge address', 'out.bridgeUrl', 'text')}</div>
    <div class="row" style="margin-top:10px">${field('Protocol out', 'out.proto', 'select', { options: [['artnet', 'Art-Net'], ['sacn', 'sACN (E1.31)'], ['off', 'Off (NDI only)']] })}
      ${field('Destination', 'out.dest', 'text')}${field('Frames/sec', 'out.fps', 'number', { min: 1, max: 44 })}</div>
    <div class="row" style="margin-top:10px">${field('Remote', 'out.remote', 'select', { options: [['solo', 'Standalone'], ['send', 'Play from here (send touch to PC)'], ['recv', 'Receive touch (this PC sends the light)']] })}</div>
    <p class="note" style="margin-top:6px">Tablet + PC: open <code>http://pc-ip:8090</code> on the tablet and pick <em>Play from here</em>. On the PC pick <em>Receive touch</em>.</p>
    <pre>node bridge/bridge.js</pre>
    <h3 style="margin-top:16px">NDI direct ${field('Send NDI', 'out.ndi.on', 'toggle')}</h3>
    <p class="note">The bridge sends the picture as an NDI source – no OBS. Needs once: <code>npm install grandi</code> in the Lightpad folder + NDI Tools/Runtime from ndi.video. Turns itself off when you pick <em>Play from here</em>: the PC sends the picture, and NDI from a tablet makes your touches stutter.</p>
    <div class="row">${field('Source name', 'out.ndi.name', 'text')}${field('NDI resolution', 'out.ndi.res', 'select', { options: [['out', 'Same as output'], ['1920x1080', '1920 × 1080'], ['1280x720', '1280 × 720'], ['960x540', '960 × 540'], ['640x360', '640 × 360']] })}
      ${field('Frames/sec', 'out.ndi.fps', 'select', { options: [[25, '25'], [30, '30'], [50, '50'], [60, '60']] })}</div>
    <div class="row">${field('Smooth NDI (even frame timing, ≤ 1 frame later)', 'out.ndi.smooth', 'toggle')}</div>
    <div class="row">${field('Out fade (Live / Blackout)', 'out.fade', 'select', { options: [[0, 'Cut'], [0.5, '0.5 s'], [1, '1 s'], [2, '2 s'], [3, '3 s'], [5, '5 s']] })}</div>
    <p class="note">Blackout and Live/Preview fade the output (NDI, DMX, output window) instead of cutting – your own screen keeps showing everything, so you can set up the next look before fading it in.</p>
    <p class="note" style="margin-top:8px" id="ndiStat">${esc(ndiStatusText())}</p>
    <p class="note">Art-Net: broadcast address of the lighting network or IP of node/desk. sACN: type <code>multicast</code> or an IP. Bridge: <span id="bInfo">${esc(bridgeInfoText())}</span></p>
    <div class="row" id="netBtns">${netButtons()}</div>`;
  $('#safeCard').innerHTML = `<h3>Safety</h3>
    <p class="note">With no fingers on the screen the output fades to black. Lightpad only sends while you play – it doesn't fight your cues.</p>
    ${field('Fade in', 'out.fadeIn', 'range', { min: 0, max: 2000, step: 10, fmt: v => v + ' ms' })}
    ${field('Fade out on release', 'out.fadeOut', 'range', { min: 0, max: 5000, step: 10, fmt: v => v + ' ms' })}
    <div class="row">${field('Latch (stay on after release)', 'latch', 'toggle')}${field('Show finger markers', 'markers', 'toggle')}</div>
    <p class="note">The strobe effect is limited to max 10 Hz. Use Blackout (key B) in an emergency.</p>`;
  $('#outWin').onclick = openOutputWindow;
}
function netButtons(){ const n = (bridge.info && bridge.info.nets) || []; return n.map(i => `<button class="btn small" data-dest="${esc(i.broadcast)}">Broadcast ${esc(i.broadcast)} (${esc(i.name)})</button>`).join(''); }
document.addEventListener('click', e => { const b = e.target.closest('[data-dest]'); if(!b) return; S.out.dest = b.dataset.dest; save(); sendBridgeConfig(); renderOutput(); toast('Destination: ' + S.out.dest); });
function bridgeInfoText(){ const i = bridge.info; return i && i.version ? `v${i.version}, ${i.ifaces ? i.ifaces.join(', ') : ''}` : 'not connected'; }
bindForm($('#page-output'), (p, v, type) => {
  if(p === 'out.res' && v !== 'custom'){ const [w, h] = v.split('x').map(Number); setResolution(w, h); }
  if((p === 'out.cw' || p === 'out.ch') && type === 'change'){ setResolution(S.out.cw, S.out.ch); }
  if(p === 'out.cols' || p === 'out.rows'){ if(type === 'change'){ S.out.cols = clamp(S.out.cols | 0, 1, 512); S.out.rows = clamp(S.out.rows | 0, 1, 512); E.setGrid(S.out.cols, S.out.rows); } }
  if(p === 'out.gridPreset' && v){ const [c, r] = v.split('x').map(Number); S.out.cols = c; S.out.rows = r; E.setGrid(c, r); renderOutput(); }
  if(p === 'blockView' && v) S.hexView = false; if(p === 'hexView' && v) S.blockView = false;
  if(p === 'blockView' || p === 'hexView' || p === 'latch'){ if(p === 'latch' && !v) latchOff(); renderStageBar(); }
  if(p === 'out.bridgeOn' || p === 'out.bridgeUrl'){ if(type === 'change') connectBridge(); }
  if(p === 'out.remote'){ lookSynced = bankSynced = false; lastBankIn = lastLookSent = lastBankSent = ''; renderLayers();
    if(v === 'send' && S.out.ndi.on){ S.out.ndi.on = false; save(); sendNdiConfig(); renderOutput(); toast('NDI is off here: the PC sends the picture'); } }
  if(['out.proto', 'out.dest', 'out.fps'].includes(p) && type === 'change') sendBridgeConfig();
  if(p.startsWith('out.ndi.') && type === 'change') sendNdiConfig();
  if(p === 'out.proto' && v === 'sacn' && type === 'change'){ if(S.out.dest === '255.255.255.255') { S.out.dest = 'multicast'; renderOutput(); sendBridgeConfig(); }
    if(sacnZeroUsed()) toast('sACN starts at universe 1 – fix the patch'); }
  touches.attack = S.out.fadeIn / 1000; touches.release = S.out.fadeOut / 1000;
}, { 'out.gap': v => Math.round(v * 100) + '%', 'out.fadeIn': v => v + ' ms', 'out.fadeOut': v => v + ' ms' });

$('#bkCopy').addEventListener('click', async () => { const txt = JSON.stringify(S); $('#bkText').value = txt;
  try { await navigator.clipboard.writeText(txt); toast('Copied'); } catch(_){ $('#bkText').select(); toast('Selected – copy with Ctrl+C'); } });
$('#bkLoad').addEventListener('click', () => { try { const o = JSON.parse($('#bkText').value); if(!o || !o.layers) throw 0;
  localStorage.setItem('lightpad.v1', JSON.stringify(deepMerge(DEFAULT(), o))); location.reload(); } catch(_){ toast('That doesn\'t look like a Lightpad backup'); } });
let resetArmed = 0;
$('#bkReset').addEventListener('click', e => { if(performance.now() - resetArmed > 3000){ resetArmed = performance.now(); e.target.textContent = 'Tap again to reset'; setTimeout(() => e.target.textContent = 'Reset everything', 3000); return; }
  try { localStorage.removeItem('lightpad.v1'); } catch(_){} location.reload(); });

function setResolution(w, h){
  const max = E.gl.getParameter(E.gl.MAX_TEXTURE_SIZE);
  w = Math.round(clamp(+w || 1280, 16, Math.min(8192, max))); h = Math.round(clamp(+h || 720, 16, Math.min(8192, max)));
  S.out.w = w; S.out.h = h; S.out.cw = w; S.out.ch = h; E.resize(w, h); fitStage(); renderFmtTag(); save();
  // update the fields in place (re-rendering the card would eat what you are typing in the other field)
  const sel = $('#outCard [data-p="out.res"]'); if(sel) sel.value = RES.some(r => r[0] === w && r[1] === h) ? w + 'x' + h : 'custom';
  const cw = $('#outCard [data-p="out.cw"]'), chh = $('#outCard [data-p="out.ch"]');
  if(cw && document.activeElement !== cw) cw.value = w; if(chh && document.activeElement !== chh) chh.value = h;
}

let outWin = null, outCtx = null;
function openOutputWindow(){
  outWin = window.open('', 'lightpad-output', `width=${Math.min(S.out.w, 1280)},height=${Math.min(S.out.h, 720)}`);
  if(!outWin){ toast('Popup was blocked'); return; }
  outWin.document.title = 'Lightpad output';
  outWin.document.body.style.cssText = 'margin:0;background:#000;overflow:hidden';
  outWin.document.body.innerHTML = '<canvas style="width:100vw;height:100vh;display:block;object-fit:contain"></canvas>';
  const c = outWin.document.querySelector('canvas'); c.width = S.out.w; c.height = S.out.h; outCtx = c.getContext('2d');
}

// ───────────────────────── INPUT page ─────────────────────────
let deskVals = new Uint8Array(14), deskPrev = new Int16Array(14).fill(-1), deskSeen = 0;
function renderInput(){
  $('#inCard').innerHTML = `<h3>Control from desk ${field('Active', 'input.enabled', 'toggle')}</h3>
    <p class="note">Patch a 14-channel fixture on your desk. Needs the bridge running.</p>
    <div class="row">${field('Protocol in', 'input.proto', 'select', { options: [['artnet', 'Art-Net'], ['sacn', 'sACN (E1.31)']] })}
    ${field('Universe', 'input.universe', 'number', { min: 0 })}${field('Address', 'input.address', 'number', { min: 1, max: 499 })}</div>
    <div class="row" style="margin-top:10px">${field('Priority', 'input.priority', 'select', { options: [['touch', 'Touch first (desk only on change)'], ['desk', 'Desk first (desk locks values)']] })}</div>
    <p class="note" style="margin-top:10px" id="deskSeen">${deskSeen ? 'Receiving data from desk' : 'No data received yet'}</p>`;
  $('#tempoCard').innerHTML = `<h3>Tempo source</h3>
    <div class="row">${field('Source', 'tempo.source', 'select', { options: [['intern', 'Internal (Tap)'], ['pult', 'Desk (channel 11)'], ['lyd', 'Microphone (beat detection)']] })}</div>
    <div class="row" style="margin-top:10px"><button class="btn" id="micBtn">${audio.ok ? 'Stop microphone' : 'Start microphone'}</button></div>
    <div class="meter"><i id="micLvl"></i></div>
    <p class="note" style="margin-top:10px">The microphone works when Lightpad runs from the bridge (localhost) or https – not in every preview.</p>`;
  $('#chtable').innerHTML = `<tr><th>Address</th><th>Channel and function</th><th>Value</th><th></th></tr>` + CONTROL_CHANNELS.map((c, i) =>
    `<tr><td>${S.input.address + i}</td><td>${c.ch}. ${esc(c.name)}</td><td class="n" data-cv="${i}">${deskVals[i]}</td><td><div class="bar"><i data-cb="${i}" style="width:${deskVals[i] / 2.55}%"></i></div></td></tr>`).join('');
  renderMidi(); renderAudioMod();
  $('#micBtn').onclick = async () => { try { if(audio.ok) audio.stop(); else { await audio.start(); S.tempo.source = 'lyd'; save(); } } catch(err){ toast('Microphone not allowed here'); } renderInput(); };
}
// ── MIDI ──
const MIDI_TARGETS = [...FADERS.map(f => [f.k, f.n]), ['tap', 'Tap'], ['sync', 'Sync'], ['blackout', 'Blackout'], ['latch', 'Latch'], ['loop', 'Loop'], ['auto', 'Auto'], ['bump0', 'Bump Low'], ['bump1', 'Bump Mid'], ['bump2', 'Bump High'], ['bump3', 'Bump White'],
  ...Array.from({ length: 16 }, (_, i) => ['scene' + (i + 1), 'Scene ' + (i + 1)]), ['sceneFade', 'Scene fade'], ['holdColour', 'Hold colour'], ['prep', 'Prep / GO'], ['autoRate', 'Auto speed'], ['audioIn', 'Sound'], ['audioFall', 'Sound fall'], ...Array.from({ length: 4 }, (_, i) => ['layer' + (i + 1), 'Layer ' + (i + 1) + ' on/off'])];
let midiLearn = null, midiLast = '';
const midi = new Midi(m => {
  const k = midiKey(m); midiLast = `${midiLabel(k)} = ${Math.round(m.val * 127)}`;
  if(midiLearn){ for(const t in S.midi.map) if(S.midi.map[t] === k) delete S.midi.map[t]; S.midi.map[midiLearn] = k; midiLearn = null; save(); if(page === 'input') renderMidi(); return; }
  const target = Object.keys(S.midi.map).find(t => S.midi.map[t] === k); if(!target) { const l = $('#midiLast'); if(l) l.textContent = midiLast; return; }
  if(S.faders[target] !== undefined){ if(m.type !== 'note'){ S.faders[target] = m.val; updateFader(target); save(); } return; }
  const press = m.type === 'note' ? m.on : m.val > .5;
  if(target === 'audioIn' || target === 'audioFall'){ if(m.type !== 'note'){ S[target] = m.val; renderSound(); save(); } return; }
  if(target === 'autoRate'){ if(m.type !== 'note'){ S.autoRate = m.val; renderAutoSpd(); save(); } return; }
  if(target === 'sceneFade'){ if(m.type !== 'note'){ S.sceneFade = posToFade(m.val); renderSceneFade(); save(); } return; }
  if(target.startsWith('bump')){ setBump(+target.slice(4), press); return; }
  if(!press) return;
  if(target === 'tap'){ tempo.tap(); S.tempo.bpm = tempo.bpm; }
  else if(target === 'sync') tempo.sync();
  else if(target === 'blackout') toggleBlackout();
  else if(target === 'holdColour') $('#holdCol').click();
  else if(target === 'prep'){ prep ? goPrep() : startPrep(); }
  else if(target === 'latch'){ $('#latchBtn').click(); }
  else if(target === 'loop'){ $('#loopBtn').click(); }
  else if(target === 'auto'){ $('#autoBtn').click(); }
  else if(target.startsWith('scene')){ const sc = S.scenes[+target.slice(5) - 1]; if(sc) recallScene(sc); }
  else if(target.startsWith('layer')){ const L = S.layers[+target.slice(5) - 1]; if(L && L.fx){ L.on = !L.on; renderLayers(); } }
});
function renderMidi(){
  const el = $('#midiCard'); if(!el) return;
  el.innerHTML = `<h3>MIDI-controller <button class="btn ${midi.ok ? '' : 'pri'}" id="midiBtn">${midi.ok ? 'Active' : 'Start MIDI'}</button></h3>
    <p class="note">${midi.ok ? (midi.inputs.length ? 'Devices: ' + midi.inputs.map(i => esc(i.name)).join(', ') : 'No MIDI devices found – plug one in and wait a moment') : 'Press <em>Learn</em> next to a function and move a knob or press a key on your controller.'} <span id="midiLast">${esc(midiLast)}</span></p>
    <table class="chtable midimap">${MIDI_TARGETS.map(([k, n]) => `<tr><td>${esc(n)}</td><td class="mono">${esc(midiLabel(S.midi.map[k]))}</td><td style="text-align:right"><button class="btn small ${midiLearn === k ? 'pri' : ''}" data-learn="${k}">${midiLearn === k ? 'Listening…' : 'Learn'}</button>${S.midi.map[k] ? ` <button class="btn small" data-unmap="${k}" aria-label="Remove">×</button>` : ''}</td></tr>`).join('')}</table>`;
  $('#midiBtn').onclick = async () => { try { await midi.start(); midi.onChange = () => page === 'input' && renderMidi(); } catch(e){ toast(e.message || 'MIDI not allowed here'); } renderMidi(); };
}
document.addEventListener('click', e => {
  const l = e.target.closest('[data-learn]'); if(l){ midiLearn = midiLearn === l.dataset.learn ? null : l.dataset.learn; if(!midi.ok) $('#midiBtn').click(); renderMidi(); }
  const u = e.target.closest('[data-unmap]'); if(u){ delete S.midi.map[u.dataset.unmap]; save(); renderMidi(); }
});

// ── audio → fader modulation ──
function renderAudioMod(){
  const el = $('#audioCard'); if(!el) return;
  el.innerHTML = `<h3>Sound drives faders</h3><p class="note">Tap ♪ under a fader to let the music drive it on the selected layer – the button lights up and a thin line in the fader shows the sound. The fader sets how high the sound may take it: Master at 50 % = full sound gives 50 %. Tap again to turn it off.</p>
    <div class="row">${field('Depth (how far down it goes in quiet parts)', 'audioMod.depth', 'range', { min: 0, max: 1, step: .01, fmt: v => Math.round(v * 100) + '%' })}</div>
    <p class="note" style="margin-top:8px">${audio.ok ? 'Microphone running' : 'Start the microphone under Tempo source first.'}</p>`;
}

bindForm($('#page-input'), (p, v, type) => { if(p === 'audioMod.target') renderAudioMod(); if(p.startsWith('input.') && type === 'change'){ sendBridgeConfig(); renderInput(); } if(p === 'tempo.source') tempo.source = v; });

function applyDesk(data){
  const a = S.input.address - 1; deskSeen = performance.now();
  for(let i = 0; i < 14; i++) deskVals[i] = data[a + i] || 0;
  const changed = i => deskPrev[i] !== deskVals[i];
  const force = S.input.priority === 'desk';
  const take = i => force || changed(i);
  const keys = ['master', null, null, 'size', 'heat', 'trails', 'flow', 'speed', 'density'];
  keys.forEach((k, i) => { if(k && take(i)){ S.faders[k] = deskVals[i] / 255; updateFader(k); } });
  if(take(1) && changed(1)){ const list = allEffects(); const id = list[Math.min(list.length - 1, Math.floor(deskVals[1] / 256 * list.length))].id; S.layers[0].fx = id; S.layers[0].on = true; renderLayers(); renderFxGrid(); }
  if(take(2) && changed(2)){ const pl = allPalettes(); const i = Math.min(pl.length - 1, Math.floor(deskVals[2] / 256 * pl.length)); if(i !== S.palIdx) setPalette(pl[i].c, i); }
  if(take(9) && changed(9)){ S.mirror = Math.min(4, Math.floor(deskVals[9] / 256 * 5)); touches.mirror = S.mirror; renderStageBar(); }
  if(S.tempo.source === 'pult' && changed(10) && deskVals[10] > 0) tempo.setBpm(deskVals[10] + 60);
  if(changed(11) && deskVals[11] > 127 && deskPrev[11] <= 127) tempo.sync();
  deskLatch = deskVals[12] > 127; deskBlackout = deskVals[13] > 127;
  deskPrev.set(deskVals);
  if(page === 'input'){ for(let i = 0; i < 14; i++){ const c = document.querySelector(`[data-cv="${i}"]`); if(c){ c.textContent = deskVals[i]; document.querySelector(`[data-cb="${i}"]`).style.width = deskVals[i] / 2.55 + '%'; } } const ds = $('#deskSeen'); if(ds) ds.textContent = 'Receiving data from desk'; }
}
let deskLatch = false, deskBlackout = false;

// ───────────────────────── bridge ─────────────────────────
function bridgeCfg(){ return { proto: S.out.proto, dest: S.out.dest, fps: S.out.fps, sourceName: S.out.sourceName,
  input: S.input.enabled ? { proto: S.input.proto, universe: S.input.universe } : null }; }
function sendBridgeConfig(){ bridge.config(bridgeCfg()); }
function connectBridge(){ if(S.out.bridgeOn) { bridge.cfg = bridgeCfg(); bridge.connect(S.out.bridgeUrl); } else bridge.connect(''); }
bridge.onStatus = (st) => {
  if(st !== 'online') ndiState.ok = false;
  const pill = $('#bridgePill'); pill.className = 'pill ' + (st === 'online' ? 'online' : st === 'connecting' ? 'wait' : '');
  pill.querySelector('em').textContent = st === 'online' ? 'Bridge' : st === 'off' ? 'Bridge off' : 'Bridge ' + st;
  const b = $('#bStat'); if(b){ b.className = pill.className; b.querySelector('em').textContent = st; }
  const bi = $('#bInfo'); if(bi) bi.textContent = bridgeInfoText();
  const nb = $('#netBtns'); if(nb) nb.innerHTML = netButtons();
};
// ── remote: a tablet plays, the PC renders and outputs ──
// a mirror view (?output) takes all ten fingers; a PC playing along keeps slots 0–4 for its own fingers and puts the tablet's in 5–9
const REMOTE_SLOTS = OUTPUT_ONLY ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] : [5, 6, 7, 8, 9];
let remoteSeen = 0, lastRelay = 0, lastStateJson = '';
bridge.onRelay = m => {
  // the PC (receiver) announces its format; a tablet playing for it takes the same format so fingers match the picture
  if(m.fmt){ if(S.out.remote === 'send'){ if(!fmtFromPC){ fmtFromPC = true; renderFmtTag(); } if(m.fmt[0] !== S.out.w || m.fmt[1] !== S.out.h){ setResolution(m.fmt[0], m.fmt[1]); toast(`Format from PC: ${m.fmt[0]} × ${m.fmt[1]}`); }
      if((!lookSynced || !bankSynced) && performance.now() - lastWant > 1500){ lastWant = performance.now(); bridge.relay({ want: 1 }); } } return; }
  // two-way sync: the PC answers a tablet that just connected with its look and its scene bank (the PC wins at the start)
  if(m.want && S.out.remote !== 'send' && !OUTPUT_ONLY){ lastLookSent = ''; lastBankSent = ''; return; }
  if(m.clip){ if(S.out.remote === 'recv' && !OUTPUT_ONLY) remoteClip(m.clip); return; }
  if(m.bank && !OUTPUT_ONLY && S.out.remote !== 'solo') applyBank(m.bank);
  if(m.look && S.out.remote !== 'solo') applyLook(m.look, m.lookV);
  if(S.out.remote !== 'recv') return;
  remoteSeen = performance.now();
  if(m.pts){ REMOTE_SLOTS.forEach((si, k) => { const pt = m.pts[k]; const sl = touches.slots[si];
      if(pt){ if(OUTPUT_ONLY || !sl.remote || !sl.down) touches.inject(si, pt[0], pt[1], true); sl.goal = pt; sl.anchor = null; }   // a finger already down glides to its new place (remoteGlide)
      else if(sl.remote){ sl.down = false; sl.remoteFade = true; }
      sl.remote = !!pt; if(!OUTPUT_ONLY) sl.reserved = true; }); }
  if(m.state){ const st = m.state; if(!st.v2) Object.assign(S.faders, st.faders);
    if(st.res && OUTPUT_ONLY && (st.res[0] !== S.out.w || st.res[1] !== S.out.h)){ S.out.w = st.res[0]; S.out.h = st.res[1]; E.resize(S.out.w, S.out.h); fitStage(); }
    if(st.blackout !== undefined && st.blackout !== blackout) toggleBlackout();
    if(st.text !== undefined && st.text !== S.text){ S.text = st.text; applyText(); }
    if(st.cd !== undefined && st.cd !== cdOffset) setCdOffset(st.cd);
    if(OUTPUT_ONLY && st.grid){ S.blockView = st.blockView; S.hexView = !!st.hexView; S.hexCells = st.hexCells || 20; S.out.gap = st.gap; if(st.grid[0] !== S.out.cols || st.grid[1] !== S.out.rows){ S.out.cols = st.grid[0]; S.out.rows = st.grid[1]; E.setGrid(S.out.cols, S.out.rows); } } if(st.bumps) st.bumps.forEach((v, i) => bumps[i] = v); if(!st.v2){ S.layers = st.layers; S.mirror = st.mirror; S.latch = st.latch; touches.mirror = S.mirror;
    if(st.palette.join() !== S.palette.join()) setPalette(st.palette, st.palIdx); }
    if(st.bpm && Math.abs(st.bpm - tempo.bpm) > .05) tempo.setBpm(st.bpm);
    FADERS.forEach(f => updateFader(f.k)); if(page === 'play'){ renderLayers(); renderFxGrid(); renderStageBar(); } }
  if(m.sync) tempo.sync();
  if(m.media === 'reload'){ try { const d = localStorage.getItem('lightpad.media'); if(d){ const img = new Image(); img.onload = () => loadMediaFrom(img); img.src = d; } } catch(_){} }
};
// Wi-Fi delivers the tablet's fingers in uneven lumps: glide to the newest place over ~30 ms instead of jumping
function remoteGlide(dt){ if(OUTPUT_ONLY) return; const k = 1 - Math.exp(-dt / .03);
  REMOTE_SLOTS.forEach(si => { const s = touches.slots[si]; if(!s.remote || !s.goal) return; const dx = s.goal[0] - s.rx, dy = s.goal[1] - s.ry;
    if(Math.abs(dx) > .5 || Math.abs(dy) > .5){ s.rx = s.goal[0]; s.ry = s.goal[1]; } else { s.rx += dx * k; s.ry += dy * k; } }); }   // more than half the picture = Wrap through the edge
// every finger keeps the same number all the way to the PC, also when another finger lifts; a freed number rests as long as possible so its fade-out is left in peace
const relayNo = new Array(10).fill(-1), relayT0 = new Array(10).fill(0), relayFreed = REMOTE_SLOTS.map(() => 0);
function relayPts(now){ const out = REMOTE_SLOTS.map(() => null);
  touches.slots.forEach((s, i) => { if(relayNo[i] >= 0 && (!s.down || s.t0 !== relayT0[i])){ relayFreed[relayNo[i]] = now; relayNo[i] = -1; } });
  touches.slots.forEach((s, i) => { if(!s.down) return;
    if(relayNo[i] < 0){ let best = -1; relayFreed.forEach((t, k) => { if(!relayNo.includes(k) && (best < 0 || t < relayFreed[best])) best = k; }); if(best < 0) return; relayNo[i] = best; relayT0[i] = s.t0; }
    out[relayNo[i]] = [+s.rx.toFixed(4), +s.ry.toFixed(4)]; });
  return out; }
let lastFmt = 0;
// ── two-way look + bank sync between PC and tablet: whoever changes something last wins; on connect the tablet takes the PC's ──
let lookSynced = false, bankSynced = false, lastWant = 0, lastLookSent = '', lastBankSent = '', lastBankIn = '', lastBankCheck = 0;
// The faders on the screen belong to the layer picked on THIS device, and they travel inside the layers (L.f). Only Master goes along by itself:
// sending all of them made two devices with different layers picked overwrite each other in a ring.
const commonFaders = f => Object.fromEntries(Object.entries(f).filter(([k]) => !PER.includes(k)));
let lookN = 0;   // counts changes: the highest number wins, and the PC wins a tie, so two changes at the same moment never swap places
const lookOf = () => ({ layers: prep ? prep.layers : S.layers, faders: commonFaders(prep ? prep.faders : S.faders), mirror: prep ? prep.mirror : S.mirror, latch: S.latch, palette: prep ? prep.palHex : S.palette, palIdx: prep ? prep.palIdx : S.palIdx, autoRate: S.autoRate, resBpm: !!S.resBpm, audioIn: S.audioIn, audioFall: S.audioFall });
function applyLook(L, v){ if(v && !v.first && (v.n < lookN || (v.n === lookN && !v.pc))) return;   // an older change than ours: the other device takes ours
  if(v) lookN = v.n; lookSynced = true; const mine = JSON.stringify(lookOf());
  if(prep || JSON.stringify(L) === mine){ lastLookSent = mine; return; }
  S.layers = L.layers; Object.assign(S.faders, commonFaders(L.faders));
  const own = S.layers[S.sel]; if(own && own.f) PER.forEach(k => { if(own.f[k] != null) S.faders[k] = own.f[k]; }); selShown = own; S.mirror = L.mirror; touches.mirror = S.mirror;
  if(S.latch !== L.latch){ S.latch = L.latch; if(!S.latch) latchOff(); }   // Latch off on one device lets go on both
  if(L.autoRate != null && L.autoRate !== S.autoRate){ S.autoRate = L.autoRate; renderAutoSpd(); }
  if(L.resBpm != null && L.resBpm !== !!S.resBpm) setFollow(L.resBpm);
  if(L.audioIn != null) S.audioIn = L.audioIn; if(L.audioFall != null) S.audioFall = L.audioFall; renderSound();
  if(L.palette.join() !== S.palette.join()) setPalette(L.palette, L.palIdx); else S.palIdx = L.palIdx;
  FADERS.forEach(f => updateFader(f.k)); if(page === 'play'){ renderLayers(); renderFxGrid(); renderStageBar(); } save();
  lastLookSent = JSON.stringify(lookOf()); }   // what we just took is not ours to send back
const bankOf = () => ({ scenes: S.scenes.map(sc => sc && { ...sc, thumb: undefined }), customPals: S.customPals, customFx: S.customFx || [] });
function applyBank(B){ const js = JSON.stringify(B); if(js === lastBankIn) return; lastBankIn = js; lastBankSent = js; bankSynced = true;
  if(js === JSON.stringify(bankOf())) return;
  (B.customFx || []).forEach(d => { if(!(S.customFx || []).some(x => x.id === d.id)){ try { addCustomEffect(d); (S.customFx = S.customFx || []).push(d); } catch(_){} } });
  const old = S.scenes; S.scenes = B.scenes.map((sc, i) => sc && { ...sc, thumb: old[i] && old[i].name === sc.name ? old[i].thumb : undefined });
  while(S.scenes.length < 16) S.scenes.push(null); S.customPals = B.customPals || S.customPals;
  renderScenes(); save(); toast(S.out.remote === 'send' ? 'Scenes synced from the PC' : 'Scenes synced from the tablet'); }
function syncSend(now, msg){
  if(OUTPUT_ONLY || S.out.remote === 'solo' || bridge.status !== 'online') return;
  if(S.out.remote === 'send' && !lookSynced) return;   // a tablet first takes the PC's look and bank, then it may send its own changes
  const lk = JSON.stringify(lookOf()); if(lk !== lastLookSent){ msg.lookV = { n: ++lookN, pc: S.out.remote !== 'send', first: !lastLookSent && S.out.remote !== 'send' }; lastLookSent = lk; msg.look = JSON.parse(lk); }
  if((S.out.remote !== 'send' || bankSynced) && now - lastBankCheck > 1000){ lastBankCheck = now; const bk = JSON.stringify(bankOf()); if(bk !== lastBankSent){ lastBankSent = bk; msg.bank = JSON.parse(bk); } }
}
function remoteSend(now){
  if(S.out.remote === 'recv' && !OUTPUT_ONLY && bridge.status === 'online'){ const msg = {}; syncSend(now, msg); if(msg.look || msg.bank) bridge.relay(msg); }
  if(S.out.remote !== 'send' && !OUTPUT_ONLY && bridge.status === 'online' && now - lastFmt > 1000){ lastFmt = now; bridge.relay({ fmt: [S.out.w, S.out.h], canClip: S.out.remote === 'recv' ? 2 : 0, ndiOk: !!ndiState.ok && ndiState.name === S.out.ndi.name }); }   // the PC tells the tablet its format
  if(S.out.remote === 'recv' || bridge.status !== 'online' || now - lastRelay < 16) return;
  lastRelay = now;
  const pts = relayPts(now);
  const state = { faders: prep ? prep.faders : S.faders, layers: prep ? prep.layers : S.layers, mirror: prep ? prep.mirror : S.mirror, latch: S.latch, palette: prep ? prep.palHex : S.palette, palIdx: prep ? prep.palIdx : S.palIdx, bpm: +tempo.bpm.toFixed(2),
    res: [S.out.w, S.out.h], blackout: blackout || !live, bumps, blockView: S.blockView, hexView: !!S.hexView, hexCells: S.hexCells, grid: [S.out.cols, S.out.rows], gap: S.out.gap, text: S.text, cd: cdOffset };
  if(S.out.remote === 'send'){ state.v2 = 1; delete state.layers; delete state.faders; delete state.mirror; delete state.latch; delete state.palette; delete state.palIdx; }
  const js = JSON.stringify(state); const msg = { pts };
  if(js !== lastStateJson || now % 1000 < 17){ msg.state = state; lastStateJson = js; }
  syncSend(now, msg);
  bridge.relay(msg);
}

// ── NDI straight from the bridge ──
let ndiState = { ok: false, on: false, error: '', frames: 0, dropped: 0 }, lastNdi = 0, ndiBuf = null, lastNdiStat = 0, ndiAcc = 1;
function ndiStatusText(){
  if(!S.out.ndi.on) return 'NDI is off.';
  if(bridge.status !== 'online') return 'Waiting for bridge…';
  if(ndiState.error) return '⚠ ' + ndiState.error;
  if(!ndiState.ok) return 'Starting NDI…';
  return `NDI source "${ndiState.name || S.out.ndi.name}" running · ${ndiState.frames} frames sent${ndiState.dropped ? ` · ${ndiState.dropped} dropped` : ''}${ndiState.errors ? ` · ${ndiState.errors} errors (see the bridge window)` : ''}`;
}
function sendNdiConfig(){ if(OUTPUT_ONLY) return; bridge.json({ t: 'ndi', on: !!S.out.ndi.on, name: S.out.ndi.name, fps: +S.out.ndi.fps, smooth: S.out.ndi.smooth !== false }); }
bridge.onOpen = () => { sendNdiConfig(); lookSynced = bankSynced = false; lastBankIn = ''; if(S.out.remote === 'recv') lastLookSent = ''; };
rz = initResolume({ bridge, tempo, toast, outputOnly: OUTPUT_ONLY, setBpm: b => { tempo.setBpm(b, true); S.tempo.bpm = tempo.bpm; save(); }, follow: () => !!S.resBpm, setFollow });
renderFollow();
// after a reload the old connection can still hold the name, so the bridge starts "Lightpad 2" and Resolume loses the picture: let go and take the right name back
let ndiTries = 0;
bridge.onNdi = m => {
  if(m.t === 'ndi'){ Object.assign(ndiState, { ok: m.ok, on: m.on, error: m.error || '', name: m.name });
    if(m.ok && m.name === S.out.ndi.name) ndiTries = 0;
    else if(m.ok && ndiTries < 4){ ndiTries++; setTimeout(() => { bridge.json({ t: 'ndi', on: false }); setTimeout(sendNdiConfig, 1500); }, 1000); } }
  else Object.assign(ndiState, { frames: m.frames, dropped: m.dropped, errors: m.errors || 0 });
  const el = $('#ndiStat'); if(el) el.textContent = ndiStatusText();
};
function ndiSize(){ const r = S.out.ndi.res; if(r === 'out') return [S.out.w, S.out.h]; return r.split('x').map(Number); }
function ndiSend(now){
  const R = E.ndiR; if(!R || !R.fresh) return;
  // low latency: with a new bridge only ONE frame is on its way at a time – a frame that can't go now is skipped, never queued
  if(bridge.info && bridge.info.ndiAck && bridge.ndiInflight >= 2 && now - bridge.ndiSentAt < 2000) return;   // at most 2 frames on their way
  if(bridge.ws && bridge.ws.bufferedAmount > 256 << 10) return;   // the last frame hasn't even left the browser yet: skip, don't queue
  R.fresh = false;
  const B = R.buf;   // the pixels were read straight in behind a 6-byte header: no copy (already faded by the output level in the shader)
  B[0] = 78; B[1] = 70; B[2] = R.w >> 8; B[3] = R.w & 255; B[4] = R.h >> 8; B[5] = R.h & 255;
  if(bridge.sendRaw(B)){ bridge.ndiInflight = (bridge.ndiInflight || 0) + 1; bridge.ndiSentAt = now; }
  if(now - lastNdiStat > 2000){ lastNdiStat = now; bridge.json({ t: 'ndistat' }); }
}

bridge.onDmx = (u, data) => { if(S.input.enabled && u === S.input.universe) applyDesk(data); };
$('#bridgePill').addEventListener('click', () => showPage('output'));

// ───────────────────────── LED preview + DMX monitor ─────────────────────────
const led = $('#ledprev'); const lctx = led.getContext('2d');
function drawLedPreview(){
  const [cols, rows] = E.gridSize; const px = E.gridPixels;
  const W = led.clientWidth, H = led.clientHeight; if(!W) return;
  if(led.width !== W * devicePixelRatio){ led.width = W * devicePixelRatio; led.height = H * devicePixelRatio; }
  const cw = led.width / cols, ch = led.height / rows; const g = Math.min(cw, ch) * .12;
  lctx.fillStyle = '#000'; lctx.fillRect(0, 0, led.width, led.height);
  for(let y = 0; y < rows; y++) for(let x = 0; x < cols; x++){
    const k = ((rows - 1 - y) * cols + x) * 4; lctx.fillStyle = `rgb(${px[k]},${px[k + 1]},${px[k + 2]})`;
    if(cw > 6) { lctx.beginPath(); lctx.roundRect ? lctx.roundRect(x * cw + g, y * ch + g, cw - 2 * g, ch - 2 * g, g) : lctx.rect(x * cw + g, y * ch + g, cw - 2 * g, ch - 2 * g); lctx.fill(); }
    else lctx.fillRect(x * cw, y * ch, cw + .5, ch + .5);
  }
  // extra pixel groups as outlines
  lctx.lineWidth = 2 * devicePixelRatio; lctx.font = `${12 * devicePixelRatio}px Barlow, sans-serif`;
  S.patch.groups.forEach(g => { if(!g.enabled) return; const X = g.x / 100 * led.width, Y = g.y / 100 * led.height, W = g.w / 100 * led.width, H = g.h / 100 * led.height;
    lctx.strokeStyle = '#ffffffcc'; lctx.setLineDash([6, 4]); lctx.strokeRect(X, Y, W, H); lctx.setLineDash([]);
    lctx.fillStyle = '#fff'; lctx.fillText(g.name, X + 4, Y + 14 * devicePixelRatio); });
}
let lastUniverses = new Map();
function drawDmxMon(){
  const u = +$('#monU').value; const d = lastUniverses.get(u); const mon = $('#dmxmon');
  if(!mon.children.length) mon.innerHTML = Array.from({ length: 512 }, (_, i) => `<i title="${i + 1}"><b></b></i>`).join('');
  const bars = mon.querySelectorAll('b'); for(let i = 0; i < 512; i++) bars[i].style.height = (d ? d[i] / 2.55 : 0) + '%';
}

// ───────────────────────── main loop ─────────────────────────
let audioEnv = 0, audioAt = 0;
const soundGain = v => v < .5 ? v * 2 : 4 ** (v * 2 - 1);        // slider: bottom = nothing, middle = as it comes, top = 4 x
const soundFall = v => .04 * 50 ** v;                           // seconds (time constant): .04 … 2, .35 on the slider = as before
function modFaders(){
  const t = performance.now(), dt = Math.min(.25, (t - audioAt) / 1000); audioAt = t;
  if(audio.ok){ const lvl = Math.min(1, soundGain(S.audioIn) * audio.level / Math.max(.02, audio.avg * 2.2)); audioEnv = Math.max(lvl, audioEnv * Math.exp(-dt / soundFall(S.audioFall))); }
  $('#sndLvl').style.width = (audio.ok ? audioEnv * 100 : 0) + '%';
  return S.faders;   // sound now works per layer, set on the faders themselves (see buildFaders)
}
// per-layer finger source: a layer can follow only this device's fingers or only the tablet's
const maskBufs = [new Float32Array(40), new Float32Array(40)];
function maskTouches(remote){ const b = maskBufs[remote ? 1 : 0]; b.set(touches.arr);
  touches.slots.forEach((sl, i) => { if(!!sl.remote !== remote) b[i * 4 + 2] = 0; }); return b; }
// "Rundt": the stage wraps around – a finger near one edge also appears just past the opposite edge (a ghost in a free slot),
// so a look drifting off the side comes back in on the other side without a seam
const gBufs = {}; let gMap = [];
function buildGhosts(){
  gMap = []; if(!S.wrap) return; const a = touches.arr; const free = [];
  for(let i = 0; i < 10; i++) if(a[i * 4 + 2] <= .001 && !touches.slots[i].down && !touches.slots[i].reserved) free.push(i);
  for(let i = 0; i < 10 && free.length; i++){ const amt = a[i * 4 + 2]; if(amt <= .001) continue; const x = a[i * 4], y = a[i * 4 + 1];
    const dx = x < .35 ? 1 : x > .65 ? -1 : 0, dy = 0;   // Wrap is sideways only
    if(dx) gMap.push([free.shift(), i, dx, 0]); if(dy && free.length) gMap.push([free.shift(), i, 0, dy]); }
}
function ghosted(arr, key, stride){ if(!gMap.length) return arr; const b = gBufs[key] || (gBufs[key] = new Float32Array(arr.length)); b.set(arr);
  for(const [j, i, dx, dy] of gMap){ for(let c = 0; c < stride; c++) b[j * stride + c] = arr[i * stride + c]; if(stride === 4){ b[j * 4] += dx; b[j * 4 + 1] += dy; } } return b; }
let slowSecs = 0, slowWarned = false, thumbLit = 0;
let last = performance.now(), envV = 0, frames = 0, fpsT = last, lastSend = 0, hintOff = false;
const t0 = performance.now();
// Keep rendering when the window is hidden or covered (NDI/DMX must not freeze when you click into another program).
// The browser pauses requestAnimationFrame for hidden windows, so a worker timer takes over until the window is visible again.
let lastRaf = 0, ticker = null;
try {
  ticker = new Worker(URL.createObjectURL(new Blob(['let t=null;onmessage=e=>{clearInterval(t);if(e.data>0)t=setInterval(()=>postMessage(0),e.data)}'], { type: 'text/javascript' })));
  ticker.onmessage = () => { const now = performance.now(); if(now - lastRaf > 60) step(now); };
  ticker.postMessage(Math.round(1000 / 30));
} catch(_){}
function frame(now){
  requestAnimationFrame(frame);
  lastRaf = performance.now();
  step(lastRaf);
}
// every layer keeps its own Size/Heat/Trails/Flow/Speed/Density: the faders show and edit the selected layer only (Master stays shared)
const PER = ['size', 'heat', 'trails', 'flow', 'speed', 'density'];
const FDEF = fx => ({ ...Object.fromEntries(PER.map(k => [k, FADERS.find(f => f.k === k).d])), ...((fx && fx.def) || {}) });   // an effect may start from its own defaults (fx New Year: no Trails)
let selShown = null;
function syncLayerFaders(){
  if(OUTPUT_ONLY) return;   // the output view just renders what it is sent
  S.layers.forEach(L => { if(L.fx && !L.f) L.f = Object.fromEntries(PER.map(k => [k, S.faders[k]])); else if(L.f) PER.forEach(k => { if(L.f[k] == null) L.f[k] = S.faders[k]; }); });   // old layers/scenes start from the current faders   // old layers/scenes start from the current faders
  const L = S.layers[S.sel];
  if(L !== selShown){ selShown = L; if(L && L.f){ PER.forEach(k => { S.faders[k] = L.f[k]; updateFader(k); }); } return; }
  if(L && L.f){ PER.forEach(k => { L.f[k] = S.faders[k]; }); if(L.fx) S.fxMem[L.fx] = { ...L.f }; }   // whatever moved the fader (touch, MIDI, keys) edits the selected layer, and the effect remembers it
}
function step(now){
  if(now - last < 4) return;
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  touches.attack = S.out.fadeIn / 1000; touches.release = S.out.fadeOut / 1000; touches.mirror = S.mirror;
  syncLayerFaders(); showAudLevels(); loopTick(); autoTick();
  remoteSend(now);
  // remote safety: if the tablet goes quiet, let go of its fingers so nothing stays lit
  if(S.out.remote === 'recv' && now - remoteSeen > 600) REMOTE_SLOTS.forEach(si => { const sl = touches.slots[si]; if(sl.remote){ sl.down = false; sl.remote = false; sl.remoteFade = true; } if(sl.reserved && !auto && loop.mode === 'off') sl.reserved = false; });
  remoteGlide(dt);
  const { anyDown, maxAmt } = touches.update(dt);
  if(anyDown && !hintOff){ hintOff = true; $('#hint').classList.add('off'); }
  // master envelope: follows the touches; latch keeps it up
  // self-running (Techno) layers light the stage without fingers
  const selfRun = S.layers.some(l => l.on && l.fx && !l.hold && l.opacity > .01 && SELFRUN.has(l.fx))
    // a two-shot layer keeps the stage open for its release burst after the finger is gone
    || (S.layers.some(l => l.on && l.fx && TWOSHOT.has(l.fx)) && touches.slots.some((sl, i) => !sl.down && touches.rel[i * 2] >= 0 && touches.rel[i * 2] < 1.8));
  const target = (anyDown || selfRun || S.latch || (S.input.enabled && deskLatch)) ? 1 : 0;
  const rate = target > envV ? dt / Math.max(.001, S.out.fadeIn / 1000) : dt / Math.max(.001, S.out.fadeOut / 1000);
  if(target > envV) envV = Math.min(1, envV + rate); else if(target < envV) envV = Math.max(0, envV - rate);
  if(S.input.enabled && deskLatch && !touches.slots.some(s => s.down)){ touches.inject(0, .5, .5, true); touches.slots[0].latched = true; }
  // scene crossfade of faders (master is never touched by scenes)
  if(faderT < 1 && faderTo){ faderT = Math.min(1, faderT + dt * 1000 / Math.max(1, S.palFade)); const k = faderT * faderT * (3 - 2 * faderT);
    for(const f of FADERS){ if(f.k === 'master') continue; S.faders[f.k] = faderFrom[f.k] + (faderTo[f.k] - faderFrom[f.k]) * k; updateFader(f.k); } if(faderT >= 1) save(); }
  // palette crossfade
  if(palT < 1){ palT = Math.min(1, palT + dt * 1000 / Math.max(1, palDur)); palNow = mixPal(palFrom, palTo, palT * palT * (3 - 2 * palT)); }
  audio.poll(); if(audio.ok && page === 'input'){ const m = $('#micLvl'); if(m) m.style.width = Math.min(100, audio.level * 400) + '%'; }
  const ts = tempo.state();
  const bridgeOn = bridge.status === 'online';
  const st = {
    time: (now - t0) / 1000, dt, beat: ts.beat, bar: ts.bar, bpm: ts.bpm, beatCount: ts.beatCount,
    touchArr: (buildGhosts(), ghosted(touches.arr, 'a', 4)), relArr: ghosted(touches.rel, 'r', 2), touchLocal: ghosted(maskTouches(false), 'l', 4), touchRemote: ghosted(maskTouches(true), 'm', 4), velArr: ghosted(touches.vel, 'v', 2), touchArrRaw: touches.arr, relArrRaw: touches.rel, velArrRaw: touches.vel, touchLocalRaw: maskTouches(false), touchRemoteRaw: maskTouches(true), touchDown: touches.downArr, anyDown: anyDown || (S.latch && touches.slots.some(s => s.latched)) ? 1 : 0,
    palette: palNow, faders: modFaders(), layers: S.layers, mirror: S.mirror, audioEnv: audio.ok ? audioEnv : null, audioDepth: S.audioMod.depth,
    env: Math.max(envV, 0), testPattern: S.out.test,
    grid: E.gridSize, blockView: S.blockView, hexView: !!S.hexView, hexCells: +S.hexCells || 20, blockGap: S.out.gap, bump: bumpColor(), groups: OUTPUT_ONLY ? [] : liveGroups(),
    readGrid: (bridgeOn && !OUTPUT_ONLY) || page === 'output' || page === 'patch',
    ndi: null, ndiActive: S.out.ndi.on && !OUTPUT_ONLY, cd: cdTick(),
  };
  if(xT < 1){ xT = Math.min(1, xT + dt / xDur); if(xT >= 1){ ghosts = null; E.endGhosts(); } }
  if(xT < 1){ const k = xT * xT * (3 - 2 * xT); st.layers = S.layers.map(L => ({ ...L, opacity: L.opacity * k })); st.ghosts = ghosts && ghosts.map(L => ({ ...L, opacity: L.opacity * (1 - k) })); }
  { const want = S.hexView ? 1 : 0, fs = sceneFadeSec(); hexMix = fs <= .05 ? want : want > hexMix ? Math.min(want, hexMix + dt / fs) : Math.max(want, hexMix - dt / fs); }
  st.hexMix = hexMix * hexMix * (3 - 2 * hexMix);   // Hexagons fade in/out with the scene fade time
  const oL = stepOutLevel(dt, S.input.enabled && deskBlackout); st.outLevel = oL; st.screenLevel = OUTPUT_ONLY ? oL : 1; st.blackout = oL <= 0;
  // even pacing: count frames instead of milliseconds, so 30 fps on a 60 Hz screen is exactly every 2nd frame (no 33/50 ms wobble)
  if(S.out.ndi.on && bridgeOn && ndiState.ok && !OUTPUT_ONLY){ ndiAcc = Math.min(2, ndiAcc + dt * S.out.ndi.fps); if(ndiAcc >= .98){ ndiAcc = Math.max(0, ndiAcc - 1); lastNdi = now; const [w, h] = ndiSize(); st.ndi = { w, h }; } }
  if(prep){ st.prog = { ...st, ...prep.touch, layers: prep.layers, ghosts: null, faders: { ...prep.faders, master: st.faders.master }, palette: prep.palette, mirror: prep.mirror, liOff: 200 }; st.watchLive = watchLive; }
  lastSt = st;
  E.render(st);
  if(st.ndi) ndiSend(now);
  drawMarkers();
  if(outCtx && outWin && !outWin.closed){ if(prep && !watchLive){ const W = canvas.width, H = canvas.height, pw = Math.round(W * .26), ph = Math.round(H * .26), m = Math.round(W * .012);
      outCtx.drawImage(canvas, W - pw - m, H - m - ph, pw, ph, 0, 0, outCtx.canvas.width, outCtx.canvas.height); } else outCtx.drawImage(canvas, 0, 0); }
  // send DMX
  if(st.readGrid && now - lastSend >= 1000 / S.out.fps){
    lastSend = now;
    const oL = st.outLevel; const level = st.faders.master * Math.max(envV, bumps.some(Boolean) ? 1 : 0) * oL;
    const fade = px => { if(oL >= 1) return px; const q = new Uint8Array(px.length); if(oL > 0) for(let i = 0; i < px.length; i++) q[i] = px[i] * oL; return q; };
    const grpLive = S.patch.groups.filter(g => g.enabled).map((g, i) => ({ ...g, pixels: E.groupReaders && E.groupReaders[i] ? fade(E.groupReaders[i].pixels) : new Uint8Array(g.cols * g.rows * 4) }));
    lastUniverses = buildUniverses(S.patch, E.gridSize, fade(E.gridPixels), palNow, level, grpLive);
    if(bridgeOn && S.out.remote !== 'send' && !OUTPUT_ONLY && S.out.proto !== 'off') bridge.send(lastUniverses);   // Off = NDI only, no lighting data on the network
    if(page === 'output') drawLedPreview();
    if(page === 'patch'){ if($('#monU').options.length !== lastUniverses.size) fillMonU(); drawDmxMon(); }
  }
  // give the active scene a picture once it has been lit for a moment
  if(activeScene >= 0 && S.scenes[activeScene] && !S.scenes[activeScene].thumb && envV > .9 && anyDown){ thumbLit = (thumbLit || 0) + dt; if(thumbLit > 1.5){ thumbLit = 0; S.scenes[activeScene].thumb = sceneThumb(); renderScenes(); save(); } } else thumbLit = 0;
  // tempo display
  if(frames % 3 === 0){ $('#bpm').textContent = ts.bpm.toFixed(1); $$('#dots i').forEach((d, i) => d.classList.toggle('on', i === ts.beatInBar && ts.beat < .5)); }
  frames++;
  if(now - fpsT > 1000){ const fps = Math.round(frames * 1000 / (now - fpsT)); $('#fps').textContent = fps + ' fps'; frames = 0; fpsT = now;
    // gentle hint once if the GPU can't keep up
    slowSecs = fps < 28 && document.visibilityState === 'visible' ? slowSecs + 1 : 0;
    if(slowSecs === 6 && !slowWarned && S.out.w > 960){ slowWarned = true; toast('Low frame rate – try a lower resolution under Output'); } }
}

// finger markers on the stage (UI only, never in the output)
const marks = Array.from({ length: 10 }, () => { const m = document.createElement('i'); m.className = 'mk'; $('#stage').appendChild(m); return m; });
function drawMarkers(){
  const show = S.markers !== false;
  touches.slots.forEach((s, i) => { const m = marks[i]; const on = show && (s.down || s.amt > .02);
    if(!on){ if(m.style.opacity !== '0') m.style.opacity = '0'; return; }
    m.style.opacity = (s.down ? .9 : s.amt * .6).toFixed(2); m.style.left = s.rx * 100 + '%'; m.style.top = (1 - s.ry) * 100 + '%';
    m.classList.toggle('lt', !!s.latched); });
}

// ───────────────────────── boot ─────────────────────────
updateAccent(); buildFaders(); renderLoop(); renderAutoSpd(); renderSound(); renderLayers(); renderCats(); renderFxGrid(); renderStageBar(); renderScenes();
touches.mirror = S.mirror; tempo.source = S.tempo.source;
fitStage();
const layerFx = [...new Set(S.layers.map(l => l.fx).filter(id => id && EFFECTS.some(e => e.id === id)))];
const wanted = [...new Set([...layerFx, ...EFFECTS.map(e => e.id)])];
let ready = false;
E.warmup(wanted, (p, eng) => {
  $('#loadbar').style.width = p * 100 + '%';
  if(!ready && layerFx.every(id => eng.programs.has(id))){ ready = true; $('#loading').classList.add('off'); }
  if(p >= 1){ if(!ready){ ready = true; $('#loading').classList.add('off'); } renderFxGrid(); setTimeout(makeThumbs, 300); }
});
if(S.out.bridgeOn) connectBridge(); else bridge.onStatus('off');
const h0 = location.hash.slice(1); if(['colour', 'patch', 'output', 'input', 'resolume', 'extra'].includes(h0)) showPage(h0);
requestAnimationFrame(frame);
// keep the screen awake while playing (where allowed)
let wake = null; const askWake = async () => { try { if('wakeLock' in navigator && !wake && document.visibilityState === 'visible') { wake = await navigator.wakeLock.request('screen'); wake.addEventListener('release', () => wake = null); } } catch(_){} };
document.addEventListener('pointerdown', askWake, { once: true }); document.addEventListener('visibilitychange', askWake);
// offline cache when served from GitHub Pages or the bridge (not inside sandboxed previews)
try { if('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost') && window.top === window) navigator.serviceWorker.register('sw.js').catch(() => {}); } catch(_){}

// for testing / automation
window.lightpad = { get outLevel(){ return outLevel; }, get ytAud(){ return ytAud; }, S, E, touches, tempo, bridge, midi, showPage, setPalette, recallScene, renderLayers, renderFxGrid, startRehearsal, setCdOffset, setResolution };

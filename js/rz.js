// Resolume tab: effects on the composition, the layers and the playing clips – strength faders, on/off, blend modes and
// colours – plus a step sequencer that switches effects (or pushes a fader) on chosen steps, in time with Lightpad's BPM.
// Everything goes through the bridge on the PC, which talks to Resolume's webserver (see bridge/resolume.js).
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const KEY = 'lightpad.rz';

export function initResolume({ bridge, tempo, toast, outputOnly, setBpm, follow, setFollow }){
  let R = { host: '127.0.0.1', port: 8080, bpmSync: false, n: 8, div: 1, run: false, tracks: [], open: {} };
  try { Object.assign(R, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch(_){}
  const save = () => { if(outputOnly) return; try { localStorage.setItem(KEY, JSON.stringify(R)); } catch(_){} };
  let comp = null, err = '', visible = false, poll = null, dragging = 0, lastJ = '';
  const byId = new Map();        // param id → { p, label, scope, fx }

  const send = o => { if(bridge.status !== 'online') return false; bridge.json({ t: 'rz', host: R.host, port: R.port, ...o }); return true; };
  const get = () => send({ op: 'get' });

  // ── sequencer → bridge ──
  function seqMsg(){
    return { op: 'seq', run: R.run, div: R.div, bpm: tempo.bpm, beats: tempo.beats(),
      tracks: R.tracks.map(t => ({ id: t.id, kind: t.kind, steps: t.steps.slice(0, R.n), on: t.on, off: t.off, rest: t.rest })) };
  }
  let seqSent = 0, lastBpm = 0, folAt = 0, folOk = null;
  const askTempo = () => { folAt = performance.now(); send({ op: 'tempo' }); };
  const pushSeq = () => { if(send(seqMsg())) seqSent = performance.now(); };
  setInterval(() => {           // keep the PC's clock on Lightpad's beat (tap, BPM changes, audio sync)
    if(bridge.status !== 'online' || outputOnly) return;
    if(follow() && performance.now() - folAt > 2000) askTempo();       // locked to Resolume: keep reading its tempo, whatever page is open
    const bpm = tempo.bpm;
    if(R.run && (Math.abs(bpm - lastBpm) > .01 || performance.now() - seqSent > 4000)) pushSeq();
    if(R.bpmSync && !follow() && Math.abs(bpm - lastBpm) > .01) send({ op: 'bpm', bpm });
    lastBpm = bpm;
    if(visible){ drawPlayhead(); setStat(); }
  }, 50);

  // ── bridge answers ──
  bridge.onRz = m => {
    if('tempo' in m){ if(!follow()) return; folAt = performance.now(); if((folOk !== false) !== m.ok) toast(m.ok ? 'Resolume answers again – following its BPM' : 'Resolume does not answer – keeping the last BPM'); folOk = m.ok;
      if(m.ok && Math.abs(m.tempo - tempo.bpm) > .005) setBpm(m.tempo); return; }
    if(!m.ok){ lastJ = ''; err = m.error === 'timeout' || /fetch failed|ECONNREFUSED/.test(m.error) ? 'no answer' : m.error; comp = null; render(); return; }
    const j = JSON.stringify(m.comp), same = j === lastJ; lastJ = j;
    err = ''; comp = m.comp; remap();
    const a = document.activeElement, busy = a && page && page.contains(a) && /^(SELECT|INPUT)$/.test(a.tagName) && a.type !== 'checkbox';
    if(!same && !dragging && !busy) render(); else setStat();
  };
  // after a refresh, find each sequencer track again by its name (ids can change when a composition is reloaded)
  function remap(){
    byId.clear();
    for(const s of comp.scopes){
      if(s.blend) byId.set(String(s.blend.id), { p: s.blend, label: `${s.title} · Blend mode`, scope: s });
      for(const fx of s.effects){
        if(fx.bypass) byId.set(String(fx.bypass.id), { p: { id: fx.bypass.id, kind: 'fx', value: !fx.bypass.value }, label: `${s.title} · ${fx.name}`, scope: s, fx });
        for(const p of fx.params) byId.set(String(p.id), { p, label: `${s.title} · ${fx.name} · ${p.name}`, scope: s, fx });
      }
    }
    let moved = false;
    for(const t of R.tracks){
      if(byId.has(String(t.id))) continue;
      for(const [id, e] of byId) if(e.label === t.label && (e.p.kind === t.kind || (t.kind === 'fx' && e.p.kind === 'fx'))){ t.id = +id; moved = true; break; }
    }
    if(moved){ save(); if(R.run) pushSeq(); }
  }

  // ── rendering ──
  const page = $('#rzBody');
  function status(){
    if(outputOnly) return 'This is the output window – use the Resolume tab in the main Lightpad.';
    if(bridge.status !== 'online') return 'Waiting for the bridge on the PC…';
    if(err === 'no answer') return `No answer from Resolume on ${R.host}:${R.port}. In Resolume: Preferences → Webserver → turn on “Enable Webserver & REST API” (port ${R.port}).`;
    if(err) return 'Resolume: ' + err;
    if(!comp) return 'Asking Resolume…';
    return `Connected to “${comp.name}”${comp.bpm ? ` · Resolume ${(+comp.bpm).toFixed(1)} BPM` : ''}`;
  }
  const pct = p => p.max > p.min ? (p.value - p.min) / (p.max - p.min) : 0;
  const isSeq = id => R.tracks.some(t => String(t.id) === String(id));
  function ctl(p){
    const seqBtn = (p.kind === 'range' || p.kind === 'bool') ? `<button class="rz-sq${isSeq(p.id) ? ' on' : ''}" data-seqadd="${p.id}" title="Put on the sequencer">▦</button>` : '';
    if(p.kind === 'range') return `<label class="rz-p"><span>${esc(p.name)}</span><input type="range" min="0" max="1000" value="${Math.round(pct(p) * 1000)}" data-rng="${p.id}">${seqBtn}</label>`;
    if(p.kind === 'bool') return `<div class="rz-p"><span>${esc(p.name)}</span><button class="btn rz-b${p.value ? ' on' : ''}" data-bool="${p.id}">${p.value ? 'On' : 'Off'}</button>${seqBtn}</div>`;
    if(p.kind === 'choice') return `<label class="rz-p"><span>${esc(p.name)}</span><select data-ch="${p.id}">${p.options.map(o => `<option${o === p.value ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
    if(p.kind === 'color'){ const v = String(p.value || '#ffffff').slice(0, 7); return `<label class="rz-p"><span>${esc(p.name)}</span><input type="color" value="${esc(v)}" data-col="${p.id}"></label>`; }
    return '';
  }
  function fxCard(s, fx){
    const k = s.key + ':' + fx.key, open = !!R.open[k], on = fx.bypass ? !fx.bypass.value : true;
    const strength = fx.params.find(p => p.kind === 'range' && /^opacity$/i.test(p.name));
    return `<div class="rz-fx${on ? '' : ' off'}">
      <div class="rz-fxh">
        ${fx.bypass ? `<button class="btn rz-on${on ? ' on' : ''}" data-fx="${fx.bypass.id}">${on ? 'On' : 'Off'}</button>` : ''}
        <b>${esc(fx.name)}</b>
        ${strength ? `<input type="range" class="rz-str" min="0" max="1000" value="${Math.round(pct(strength) * 1000)}" data-rng="${strength.id}" title="Strength">` : '<i></i>'}
        ${fx.bypass ? `<button class="rz-sq${isSeq(fx.bypass.id) ? ' on' : ''}" data-seqfx="${fx.bypass.id}" title="Switch it on the sequencer">▦</button>` : ''}
        <button class="rz-more" data-open="${esc(k)}">${open ? '▴' : '▾'} ${fx.params.length}</button>
      </div>
      ${open ? `<div class="rz-ps">${fx.params.map(ctl).join('')}</div>` : ''}
    </div>`;
  }
  function scopeCard(s){
    if(!s.effects.length && !s.blend) return '';
    const kind = s.key === 'comp' ? 'Composition' : s.clipOf ? `Clip on layer ${s.clipOf}` : `Layer ${s.layer}`;
    return `<div class="card rz-scope"><h3><span><small class="rz-k">${kind}</small> ${esc(s.title)}</span>${s.blend ? `<select data-ch="${s.blend.id}" title="Blend mode">${s.blend.options.map(o => `<option${o === s.blend.value ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>` : ''}</h3>
      ${s.effects.length ? s.effects.map(fx => fxCard(s, fx)).join('') : '<p class="note">No effects here.</p>'}</div>`;
  }
  function trkPct(t){ const e = entry(t.id); const p = e && e.p; return p && p.max > p.min ? (t.on - p.min) / (p.max - p.min) : t.on; }
  // ready-made patterns – p = position in beats (step i ÷ steps per beat), len = the whole loop in beats
  const PATS = [
    ['24', '2 og 4', p => p % 2 === 1],
    ['13', '1 og 3', p => p % 2 === 0],
    ['beats', 'Hvert slag', p => p % 1 === 0],
    ['ones', 'Alle 1\'ere', p => p % 4 === 0],
    ['one8', '1\'eren hver 2. takt', p => p % 8 === 0],
    ['332', '3-3-2', p => [0, 3, 6].includes(p % 8)],
    ['off', 'Off-beat (½-slag)', p => p % 1 === .5],
    ['last', 'Sidste slag pr. 8', p => p % 8 === 7],
    ['fill', 'Fill: sidste takt', (p, len) => p >= len - 4],
    ['all', 'Alle steps', () => true],
    ['none', 'Ryd', () => false],
  ];
  const patSel = ti => `<select class="rz-pat" data-pat="${ti}" title="Vælg et færdigt mønster"><option value="">Mønster…</option>${PATS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select>`;
  function seqCard(){
    const steps = n => Array.from({ length: R.n }, (_, i) => n[i]);
    const rows = R.tracks.map((t, ti) => `<div class="rz-tr">
        <div class="rz-tn"><b title="${esc(t.label)}">${esc(t.label.split(' · ').slice(1).join(' · ') || t.label)}</b><small>${esc(t.label.split(' · ')[0])}</small>${t.kind === 'range' ? `<input type="range" class="rz-to" min="0" max="1000" value="${Math.round(trkPct(t) * 1000)}" data-to="${ti}" title="Value on the lit steps">` : ''}${patSel(ti)}</div>
        <div class="rz-st" style="--n:${R.n}">${steps(t.steps).map((v, i) => `<button class="${v ? 'on' : ''}${i % 4 === 0 ? ' bar' : ''}" data-step="${ti}:${i}"></button>`).join('')}</div>
        <button class="rz-x" data-del="${ti}" title="Remove">✕</button></div>`).join('');
    return `<div class="card rz-seq"><h3>Sequencer
      <span class="row" style="gap:6px;flex-wrap:wrap">
        <select id="rzN">${[4, 8, 16, 32].map(n => `<option value="${n}"${n === R.n ? ' selected' : ''}>${n} steps</option>`).join('')}</select>
        <select id="rzDiv">${[[.25, '1 step = 1 bar'], [.5, '1 step = 2 beats'], [1, '1 step = 1 beat'], [2, '1 step = ½ beat'], [4, '1 step = ¼ beat']].map(([v, l]) => `<option value="${v}"${v === R.div ? ' selected' : ''}>${l}</option>`).join('')}</select>
        <button class="btn${R.run ? ' pri' : ''}" id="rzRun">${R.run ? '■ Stop' : '▶ Run'}</button></span></h3>
      ${R.tracks.length ? rows : '<p class="note">Press ▦ next to an effect (switches it on/off) or a fader (jumps to a value) to put it here. Then tap the steps where it should hit – e.g. 2 and 4 – and press Run. It follows Lightpad\'s BPM; tap the tempo or use the audio sync up top.</p>'}
    </div>`;
  }
  function render(){
    if(!page) return;
    const st = `<div class="card rz-top"><div class="row" style="gap:10px;flex-wrap:wrap;align-items:center">
        <span class="note" style="flex:1;min-width:220px" id="rzStat">${esc(status())}</span>
        <label class="row" style="gap:6px;align-items:center"><input type="checkbox" id="rzBpm"${R.bpmSync ? ' checked' : ''}> <span>Send Lightpad's BPM to Resolume</span></label>
        <button class="btn${follow() ? ' on' : ''}" id="rzTake" aria-pressed="${follow()}" title="On = Lightpad always uses Resolume's tempo, on the PC and the tablet. Tap again to let go">Use Resolume's BPM${follow() ? ' ✓' : ''}</button>
        <button class="btn" id="rzRefresh">↻ Refresh</button>
        <details><summary class="note">Resolume address</summary><div class="row" style="gap:6px;margin-top:6px"><input id="rzHost" value="${esc(R.host)}" style="width:140px"> <input id="rzPort" type="number" value="${R.port}" style="width:90px"></div><p class="note">127.0.0.1 = Resolume runs on the same PC as the bridge.</p></details>
      </div></div>`;
    page.innerHTML = st + seqCard() + (comp ? comp.scopes.map(scopeCard).join('') : '');
    drawPlayhead(true);
  }
  function setStat(){ const el = document.getElementById('rzStat'); if(el){ const t = status(); if(el.textContent !== t) el.textContent = t; } }
  let lastHead = -1;
  function drawPlayhead(force){
    if(!R.run && !force) return;
    const n = R.n, i = R.run ? ((Math.floor(tempo.beats() * R.div + 1e-6) % n) + n) % n : -1;
    if(i === lastHead && !force) return; lastHead = i;
    page && page.querySelectorAll('.rz-st').forEach(row => [...row.children].forEach((b, j) => b.classList.toggle('now', j === i)));
  }

  // ── input ──
  const entry = id => byId.get(String(id));
  function setVal(id, value){ const e = entry(id); if(e) e.p.value = value; send({ op: 'set', id: +id, value }); }
  let rT = 0, rPend = null;
  page && page.addEventListener('input', e => {
    const r = e.target.closest('[data-rng]');
    if(r){ const e2 = entry(r.dataset.rng); if(!e2) return; const p = e2.p; const v = p.min + (+r.value / 1000) * (p.max - p.min);
      p.value = v; rPend = [r.dataset.rng, v]; const now = performance.now();
      if(now - rT > 33){ rT = now; send({ op: 'set', id: +rPend[0], value: rPend[1] }); rPend = null; }
      else setTimeout(() => { if(rPend){ send({ op: 'set', id: +rPend[0], value: rPend[1] }); rPend = null; rT = performance.now(); } }, 40);
      return; }
    const to = e.target.closest('[data-to]');
    if(to){ const t = R.tracks[+to.dataset.to]; const e2 = t && entry(t.id); if(!t) return; const p = e2 ? e2.p : { min: 0, max: 1 };
      t.on = p.min + (+to.value / 1000) * (p.max - p.min); save(); if(R.run) pushSeq(); return; }
    const c = e.target.closest('[data-col]');
    if(c){ const e2 = entry(c.dataset.col); const old = String(e2 && e2.p.value || ''); setVal(c.dataset.col, c.value + (old.length === 9 ? old.slice(7) : '')); }
  });
  page && page.addEventListener('pointerdown', e => { if(e.target.matches('input[type=range]')) dragging++; });
  window.addEventListener('pointerup', () => { if(dragging){ dragging = 0; } });
  page && page.addEventListener('change', e => {
    const t = e.target;
    if(t.dataset.ch){ setVal(t.dataset.ch, t.value); return; }
    if(t.id === 'rzBpm'){ R.bpmSync = t.checked; if(t.checked && follow()) setFollow(false); save(); if(t.checked) send({ op: 'bpm', bpm: tempo.bpm }); return; }
    if(t.id === 'rzN'){ R.n = +t.value; for(const tr of R.tracks) while(tr.steps.length < R.n) tr.steps.push(false); save(); render(); if(R.run) pushSeq(); return; }
    if(t.dataset.pat !== undefined && t.value){
      const tr = R.tracks[+t.dataset.pat], pat = PATS.find(x => x[0] === t.value); if(!tr || !pat) return;
      const len = R.n / R.div; tr.steps = Array.from({ length: Math.max(R.n, tr.steps.length) }, (_, i) => i < R.n && pat[2](Math.round(i / R.div * 1000) / 1000, len));
      if(t.value === 'off' && R.div < 2) toast('Off-beat kræver ½ eller ¼ slag pr. step');
      save(); render(); if(R.run) pushSeq(); return; }
    if(t.id === 'rzDiv'){ R.div = +t.value; save(); if(R.run) pushSeq(); return; }
    if(t.id === 'rzHost' || t.id === 'rzPort'){ R.host = $('#rzHost').value.trim() || '127.0.0.1'; R.port = +$('#rzPort').value || 8080; save(); comp = null; get(); render(); }
  });
  page && page.addEventListener('click', e => {
    const b = e.target.closest('button, summary'); if(!b) return;
    if(b.id === 'rzTake'){ const on = !follow(); if(on && R.bpmSync){ R.bpmSync = false; save(); } setFollow(on); toast(on ? 'Always Resolume\'s BPM – tap Sync on the 1' : 'Lightpad has its own BPM again'); return; }
    if(b.id === 'rzRefresh'){ get(); toast('Asking Resolume…'); return; }
    if(b.id === 'rzRun'){
      if(!R.run && !R.tracks.length){ toast('Put an effect on the sequencer first (▦)'); return; }
      R.run = !R.run; save(); pushSeq(); render(); return; }
    if(b.dataset.fx){ const e2 = entry(b.dataset.fx); if(!e2) return; const on = !e2.fx.bypass.value; e2.fx.bypass.value = on; e2.p.value = !on;
      send({ op: 'set', id: +b.dataset.fx, value: on }); render(); return; }
    if(b.dataset.bool){ const e2 = entry(b.dataset.bool); if(!e2) return; setVal(b.dataset.bool, !e2.p.value); render(); return; }
    if(b.dataset.open){ R.open[b.dataset.open] = !R.open[b.dataset.open]; save(); render(); return; }
    if(b.dataset.seqfx || b.dataset.seqadd){
      const id = b.dataset.seqfx || b.dataset.seqadd, e2 = entry(id); if(!e2) return;
      const i = R.tracks.findIndex(t => String(t.id) === String(id));
      if(i >= 0){ R.tracks.splice(i, 1); }
      else {
        const steps = Array.from({ length: R.n }, (_, j) => j % 2 === 1);       // starts on 2 and 4
        if(b.dataset.seqfx) R.tracks.push({ id: +id, kind: 'fx', label: e2.label, steps, rest: !!e2.fx.bypass.value });
        else if(e2.p.kind === 'bool') R.tracks.push({ id: +id, kind: 'bool', label: e2.label, steps, rest: !!e2.p.value });
        else { const p = e2.p; const cur = p.value, hi = cur >= p.min + (p.max - p.min) * .9 ? p.min : p.max;
          R.tracks.push({ id: +id, kind: 'range', label: e2.label, steps, off: cur, on: hi, rest: cur }); }
        toast('On the sequencer – tap the steps');
      }
      save(); if(R.run) pushSeq(); render(); return; }
    if(b.dataset.step){ const [ti, si] = b.dataset.step.split(':').map(Number); const t = R.tracks[ti]; if(!t) return;
      while(t.steps.length < R.n) t.steps.push(false); t.steps[si] = !t.steps[si]; b.classList.toggle('on', t.steps[si]); save(); if(R.run) pushSeq(); return; }
    if(b.dataset.del){ const t = R.tracks.splice(+b.dataset.del, 1)[0]; if(t && R.run && t.rest !== undefined) send({ op: 'set', id: t.id, value: t.rest }); save(); if(R.run) pushSeq(); render(); return; }
  });

  // ── page visibility: refresh while the tab is open ──
  function show(on){
    visible = on; clearInterval(poll); poll = null;
    if(on){ get(); render(); poll = setInterval(() => { if(!dragging && !document.hidden) get(); }, 2500); }
  }
  const prevOpen = bridge.onOpen;
  bridge.onOpen = () => { prevOpen && prevOpen(); if(R.run) pushSeq(); if(visible) get(); };
  render();
  return { show, refresh: render };
}

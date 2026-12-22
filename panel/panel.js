'use strict';
// AI-panel: static page. Each viewer uses their own API keys, kept in this browser only.
const $ = id => document.getElementById(id);
const AI = {
  claude: { name: 'Claude', model: 'claude-sonnet-5-6', voice: 'Kore', hint: 'sk-ant-…' },
  gpt: { name: 'ChatGPT', model: 'gpt-6.2-sol', voice: 'Puck', hint: 'sk-…' },
  gemini: { name: 'Gemini', model: 'gemini-3.8-flash', voice: 'Charon', hint: 'AI Studio-nøgle (giver også stemmer og ører)' }
};
const TTS_MODEL = 'gemini-3.8-flash-tts';
const STORE = 'ai-panel-v1';
let cfg = { keys: {}, models: {}, rounds: 1, speak: true, auto: true };
try { cfg = Object.assign(cfg, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch (e) {}
const saveCfg = () => { try { localStorage.setItem(STORE, JSON.stringify(cfg)); return true; } catch (e) { return false; } };
const active = () => Object.keys(AI).filter(k => cfg.keys[k]);
const model = k => cfg.models[k] || AI[k].model;

let history = [];      // {who, text} – only what was actually shown/heard
let run = null;        // AbortController for the current discussion
let rec = null;        // current recording
let earsDown = false;  // Gemini transcription failed: use the browser's dictation instead
let ctx = null, source = null, lock = null;

/* ── UI ── */
const status = t => { $('status').textContent = t; };
function button(mode) {
  $('talk').className = mode || '';
  $('talk').textContent = mode === 'listening' ? 'Jeg lytter – tryk når du er færdig' : mode === 'writing' ? 'Skriver det ned – tryk for at annullere' : mode === 'busy' ? 'Afbryd og tal' : 'Tryk og tal';
}
function seats(talking) {
  $('seats').replaceChildren(...Object.keys(AI).map(k => {
    const d = document.createElement('div');
    d.className = 'seat ' + k + (cfg.keys[k] ? '' : ' off') + (talking === k ? ' talking' : '');
    const s = document.createElement('small');
    s.textContent = !cfg.keys[k] ? 'mangler nøgle' : talking === k ? 'taler' : 'med';
    d.append(AI[k].name, s);
    return d;
  }));
}
function show(who, text) {
  $('log').querySelector('.empty')?.remove();
  const p = document.createElement('p');
  p.className = 'msg ' + who;
  const b = document.createElement('b');
  b.textContent = AI[who]?.name || (who === 'me' ? 'Dig' : 'Fejl');
  p.append(b, text);
  $('log').append(p);
  p.scrollIntoView({ block: 'end' });
}
function empty() {
  const p = document.createElement('p');
  p.className = 'empty';
  p.textContent = 'Stil et spørgsmål. Panelet svarer på skift, reagerer på hinanden og giver bolden tilbage til dig.';
  $('log').replaceChildren(p);
}

/* ── API calls ── */
const wait = (ms, signal) => new Promise(ok => { const t = setTimeout(ok, ms); signal.addEventListener('abort', () => { clearTimeout(t); ok(); }, { once: true }); });
// Overloaded services (503/529) get a second try before we give up
async function post(...a) {
  try { return await postOnce(...a); }
  catch (e) { const signal = a[3]; if (!e.busy || e.slow || signal.aborted) throw e; await wait(1200, signal); return postOnce(...a); }
}
async function postOnce(url, headers, body, signal, ms = 60000) {
  let r;
  const ac = new AbortController(), stop = () => ac.abort();
  let slow = false, raw = '';
  const timer = setTimeout(() => { slow = true; ac.abort(); }, ms);
  signal.addEventListener('abort', stop);
  if (signal.aborted) stop();
  const form = body instanceof FormData;            // the browser sets the content type for uploads
  try {
    r = await fetch(url, { method: 'POST', headers: form ? headers : { 'content-type': 'application/json', ...headers }, body: form ? body : JSON.stringify(body), signal: ac.signal });
    raw = await r.text();
  } catch (e) {
    if (signal.aborted) throw e;
    throw Object.assign(new Error(slow ? 'svarede ikke i tide' : 'ingen forbindelse'), { busy: slow, slow });
  } finally { clearTimeout(timer); signal.removeEventListener('abort', stop); }
  let j = {}; try { j = JSON.parse(raw); } catch (e) {}
  if (!r.ok) {
    // Services wrap errors differently: {error:{message}}, [{error}], {error:"…"}, {message} or plain text
    const o = Array.isArray(j) ? j[0] || {} : j, er = o.error ?? o;
    const msg = String((typeof er === 'string' ? er : er.message || er.code || er.status) || raw || '').trim();
    const why = /api.?key/i.test(msg) && r.status === 400 ? 'nøglen blev afvist' : r.status === 401 || r.status === 403 ? 'nøglen blev afvist' : r.status === 429 ? 'kvoten er brugt, eller der mangler betaling' : r.status === 404 ? 'modellen findes ikke' : 'fejl ' + r.status;
    throw Object.assign(new Error((r.status === 503 || r.status === 529 ? 'tjenesten har travlt lige nu' : why) + (msg ? ' (' + msg.slice(0, 300) + ')' : '')), { busy: [500, 503, 529].includes(r.status) });
  }
  return j;
}
// When a Gemini model is overloaded, move on to a sibling model
const SPARE = { 'gemini-3.8-flash-tts': ['gemini-3.8-flash-lite-tts'] };
async function geminiPost(body, signal, ms = 25000) {
  const models = [...new Set([body.model, ...(ms === 10000 && cfg.keys.gpt ? [] : SPARE[body.model] || ['gemini-3.6-flash', 'gemini-3.5-flash-lite'])])];
  for (let i = 0; ; i++) {
    try { return await post('https://generativelanguage.googleapis.com/v1beta/interactions', { 'x-goog-api-key': cfg.keys.gemini }, { store: false, ...body, model: models[i] }, signal, ms); }
    catch (e) { if (!e.busy || signal.aborted || i === models.length - 1) throw e; }
  }
}
const geminiParts = (j, type) => (j.steps || []).filter(s => s.type === 'model_output').flatMap(s => s.content || []).filter(c => c.type === type);

const ASK = {
  async claude(sys, text, signal) {
    const j = await post('https://api.anthropic.com/v1/messages',
      { 'x-api-key': cfg.keys.claude, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      { model: model('claude'), max_tokens: 3000, system: sys, messages: [{ role: 'user', content: text }] }, signal);
    return (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
  },
  async gpt(sys, text, signal) {
    const j = await post('https://api.openai.com/v1/responses', { authorization: 'Bearer ' + cfg.keys.gpt },
      { model: model('gpt'), instructions: sys, input: text, reasoning: { effort: 'low' }, store: false }, signal);
    return (j.output || []).filter(o => o.type === 'message').flatMap(o => o.content || []).filter(c => c.type === 'output_text').map(c => c.text).join('');
  },
  async gemini(sys, text, signal) {
    const j = await geminiPost({ model: model('gemini'), system_instruction: sys, input: text, generation_config: { thinking_level: 'low' } }, signal);
    return geminiParts(j, 'text').map(c => c.text).join('');
  }
};

function prompt(k, talk, last, solo) {
  const others = active().filter(x => x !== k).map(x => AI[x].name).join(' og ');
  const sys = `Du er ${AI[k].name} i en mundtlig paneldiskussion med værten Kenneth${others ? ' og ' + others : ''}. ` +
    'Svar på dansk i talesprog, højst fire korte sætninger, uden lister, overskrifter eller links, for det bliver læst højt. ' +
    'Tal kun som dig selv, og skriv ikke dit navn foran. Sig noget nyt: byg videre på, ret eller udfordr de andre med en konkret grund, og vær ikke enig af høflighed. Sig det, når du er usikker; du kan ikke slå ting op på nettet her.' +
    (last && !solo ? ' Du har sidste ord i denne omgang: saml kort op på, hvor I er enige og uenige, og giv bolden til Kenneth med ét konkret spørgsmål.' : '');
  const text = 'Samtalen indtil nu:\n\n' + talk.slice(-40).map(m => (m.who === 'me' ? 'Kenneth' : AI[m.who].name) + ': ' + m.text).join('\n\n') + '\n\nNu er det din tur.';
  return [sys, text];
}

/* ── Voice out ── */
function audio() {
  ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  return ctx;
}
async function synth(k, text, signal) {
  if (!cfg.speak || !cfg.keys.gemini) return null;
  try {
    const j = await geminiPost({ model: TTS_MODEL,
      input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style: 'natural, engaged conversation, Danish' }] }] }],
      response_format: { type: 'audio', mime_type: 'audio/wav' }, generation_config: { speech_config: [{ voice: AI[k].voice }] } }, signal);
    const data = geminiParts(j, 'audio')[0]?.data;
    if (!data) return null;
    const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
    return await audio().decodeAudioData(bytes.buffer);
  } catch (e) { if (signal.aborted) throw e; console.warn('TTS', e.message); return null; }
}
function play(k, text, buf, signal) {
  if (!cfg.speak) return Promise.resolve();
  return new Promise(done => {
    let timer;
    const end = () => { clearTimeout(timer); signal.removeEventListener('abort', stop); done(); };
    const stop = () => { try { source?.stop(); } catch (e) {} window.speechSynthesis?.cancel(); end(); };
    signal.addEventListener('abort', stop);
    if (signal.aborted) return stop();
    if (buf) {
      source = audio().createBufferSource();
      source.buffer = buf; source.connect(ctx.destination); source.onended = end; source.start();
      timer = setTimeout(end, buf.duration * 1000 + 4000);
    } else if (window.speechSynthesis) {           // the phone's own voice
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'da-DK'; u.pitch = { claude: 1, gpt: 1.3, gemini: .7 }[k]; u.onend = u.onerror = end;
      speechSynthesis.speak(u);
      timer = setTimeout(end, 5000 + text.length * 120);
    } else end();
  });
}

/* ── The discussion ── */
async function discuss(text) {
  text = text.trim();
  if (!text) return;
  stopAll();
  const who = active();
  if (!who.length) { status('Du mangler nøgler – åbn Opsætning'); $('settings').open || openSettings(); return; }
  const me = run = new AbortController(), sig = me.signal;
  history.push({ who: 'me', text }); show('me', text);
  button('busy'); keepAwake();
  const turns = [];
  const offset = history.filter(m => m.who === 'me').length - 1;   // rotate who starts
  for (let r = 0; r < cfg.rounds; r++) for (let i = 0; i < who.length; i++) turns.push(who[(i + offset) % who.length]);
  const talk = history.slice();
  const failed = new Set();
  let playing = Promise.resolve();
  try {
    for (let i = 0; i < turns.length; i++) {
      const k = turns[i];
      if (failed.has(k)) continue;
      if (i === 0) status(AI[k].name + ' tænker …');
      let answer = '', buf = null;
      try {
        answer = (await ASK[k](...prompt(k, talk, i === turns.length - 1, who.length === 1), sig)).trim();
        if (!answer) throw new Error('tomt svar');
      } catch (e) {
        if (sig.aborted) return;
        failed.add(k);
        await playing;
        if (!sig.aborted) show('error', AI[k].name + ': ' + e.message);
        continue;
      }
      talk.push({ who: k, text: answer });
      buf = await synth(k, answer, sig);
      await playing;                                // next answer is prepared while the current one is heard
      if (sig.aborted) return;
      history.push({ who: k, text: answer }); show(k, answer); seats(k); status(AI[k].name + ' taler');
      playing = play(k, answer, buf, sig).then(() => { if (!sig.aborted) { seats(); status('Næste tænker …'); } });
    }
    await playing;
  } catch (e) { if (!sig.aborted) show('error', e.message); }
  if (sig.aborted || run !== me) return;
  run = null; seats(); button(); status('Bolden er din');
  if (cfg.auto && cfg.speak && failed.size < who.length && !document.hidden && !$('settings').open) listen();
}
function stopAll() {
  run?.abort(); run = null;
  if (rec) { rec.cancel(); rec = null; }
  window.speechSynthesis?.cancel();
  seats(); button();
}

/* ── Voice in ── */
function wav(chunks, rate) {
  const n = chunks.reduce((a, c) => a + c.length, 0), all = new Float32Array(n);
  let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
  const step = Math.max(1, rate / 16000), out = Math.floor(n / step), v = new DataView(new ArrayBuffer(44 + out * 2));
  const str = (p, s) => [...s].forEach((c, i) => v.setUint8(p + i, c.charCodeAt(0)));
  const sr = Math.round(rate / step);
  str(0, 'RIFF'); v.setUint32(4, 36 + out * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, out * 2, true);
  for (let i = 0; i < out; i++) {
    const a = Math.floor(i * step), b = Math.max(a + 1, Math.min(n, Math.floor((i + 1) * step)));
    let s = 0; for (let j = a; j < b; j++) s += all[j];
    v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s / (b - a))) * 32767, true);
  }
  return new Uint8Array(v.buffer);
}
function b64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); }

// Speech to text: Gemini's quick model first, OpenAI as backup
async function transcribe(bytes, signal) {
  try {
    const j = await geminiPost({ model: 'gemini-3.5-flash-lite', generation_config: { thinking_level: 'minimal' }, input: [
      { type: 'text', text: 'Skriv optagelsen ordret ned på det sprog, der tales (oftest dansk). Svar kun med teksten, og svar ikke på indholdet. Er der ingen tale, så svar [stilhed].' },
      { type: 'audio', data: b64(bytes), mime_type: 'audio/wav' }] }, signal, 10000);
    return geminiParts(j, 'text').map(c => c.text).join('').trim();
  } catch (e) {
    if (signal.aborted || !cfg.keys.gpt) throw e;
    const f = new FormData();
    f.append('model', 'gpt-transcribe'); f.append('file', new Blob([bytes], { type: 'audio/wav' }), 'tale.wav');
    try { return ((await post('https://api.openai.com/v1/audio/transcriptions', { authorization: 'Bearer ' + cfg.keys.gpt }, f, signal, 15000)).text || '').trim(); }
    catch (e2) { if (signal.aborted) throw e2; throw Object.assign(new Error(e.message + ' · OpenAI: ' + e2.message), { busy: e.busy }); }
  }
}
async function listen() {
  if (rec) return;
  if (!active().length) { openSettings(); return; }
  if (!cfg.keys.gemini || (earsDown && (window.SpeechRecognition || window.webkitSpeechRecognition))) return browserListen();
  audio();
  let cancelled = false, stream = null, node = null, src = null;
  const me = rec = { cancel() { cancelled = true; close(); }, finish() { cancelled = true; } };
  const close = () => { try { src?.disconnect(); node?.disconnect(); } catch (e) {} stream?.getTracks().forEach(t => t.stop()); };
  button('listening'); status('Åbner mikrofonen …');
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) { if (rec === me) { rec = null; button(); status('Ingen adgang til mikrofonen'); } return; }
  if (cancelled) { close(); if (rec === me) { rec = null; button(); status('Klar'); } return; }
  status('Jeg lytter');
  const chunks = [], rate = ctx.sampleRate;
  let floor = .01, spoke = 0, quiet = 0, total = 0;
  src = ctx.createMediaStreamSource(stream); node = ctx.createScriptProcessor(4096, 1, 1);
  const finish = async () => {
    if (rec !== me) return;
    close();
    if (spoke < .25) { rec = null; button(); status('Jeg hørte ikke noget'); return; }
    button('writing'); status('Skriver det ned …');
    const ac = new AbortController();
    me.cancel = () => ac.abort();
    me.finish = () => { ac.abort(); if (rec === me) rec = null; button(); status('Annulleret'); };
    try {
      const t = await transcribe(wav(chunks, rate), ac.signal);
      if (rec !== me) return;
      rec = null;
      if (!t || t === '[stilhed]') { button(); status('Jeg hørte ikke noget'); } else discuss(t);
    } catch (e) { if (rec === me) { rec = null; button(); earsDown = !e.busy; status(e.busy ? 'Google har travlt – prøv igen om lidt' : 'Tryk igen – så bruger jeg browserens egen diktering'); show('error', 'Tale til tekst: ' + e.message); } }
  };
  me.finish = () => { node.onaudioprocess = null; finish(); };
  node.onaudioprocess = e => {
    if (rec !== me) return;
    const d = e.inputBuffer.getChannelData(0), dt = d.length / rate;
    chunks.push(new Float32Array(d)); total += dt;
    let s = 0; for (const x of d) s += x * x;
    const rms = Math.sqrt(s / d.length);
    floor = rms < floor ? rms : floor + (rms - floor) * .004;   // follows road noise slowly
    if (rms > Math.max(.01, floor * 2.5)) { spoke += dt; quiet = 0; } else quiet += dt;
    if ((spoke > .25 && quiet > 1.8) || (spoke <= .25 && total > 12) || total > 120) { node.onaudioprocess = null; finish(); }
  };
  src.connect(node); node.connect(ctx.destination);
}
function browserListen() {                         // without a Gemini key: the browser's own dictation
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { status('Tale kræver en Gemini-nøgle i denne browser. Du kan skrive i stedet.'); return; }
  const r = new SR(); let text = '', error = '';
  const me = rec = { cancel() { if (rec === me) rec = null; r.abort(); }, finish() { r.stop(); } };
  r.lang = 'da-DK';
  r.onresult = e => { text = [...e.results].map(x => x[0].transcript).join(' '); };
  r.onerror = e => { error = e.error; };
  r.onend = () => { if (rec !== me) return; rec = null; button(); if (text) discuss(text); else status(error === 'not-allowed' ? 'Ingen adgang til mikrofonen' : 'Jeg hørte ikke noget'); };
  button('listening'); status('Jeg lytter'); r.start();
}
async function keepAwake() { try { if (!lock || lock.released) lock = await navigator.wakeLock?.request('screen'); } catch (e) {} }

/* ── Settings ── */
function openSettings() {
  $('keys').replaceChildren(...Object.keys(AI).map(k => {
    const f = document.createElement('fieldset'); f.className = k;
    const l = document.createElement('legend'); l.textContent = AI[k].name; f.append(l);
    for (const [kind, label, val, ph] of [['key', 'Nøgle', cfg.keys[k] || '', AI[k].hint], ['model', 'Model', model(k), '']]) {
      const lb = document.createElement('label'), i = document.createElement('input');
      i.id = kind + '-' + k; i.type = kind === 'key' ? 'password' : 'text'; i.value = val; i.placeholder = ph; i.autocomplete = 'off'; i.spellcheck = false;
      lb.append(label, i); f.append(lb);
    }
    return f;
  }));
  $('rounds').value = cfg.rounds; $('speak').checked = cfg.speak; $('auto').checked = cfg.auto;
  if (!$('settings').open) $('settings').showModal();
}
$('setForm').addEventListener('submit', () => {
  for (const k of Object.keys(AI)) {
    cfg.keys[k] = $('key-' + k).value.replace(/\s+/g, '');
    const m = $('model-' + k).value.trim();
    if (m && m !== AI[k].model) cfg.models[k] = m; else delete cfg.models[k];
  }
  earsDown = false;
  cfg.rounds = +$('rounds').value; cfg.speak = $('speak').checked; cfg.auto = $('auto').checked;
  status(saveCfg() ? 'Gemt' : 'Browseren kan ikke gemme nøglerne – de virker kun, til du lukker siden'); seats();
  const kind = v => /^sk-ant-/.test(v) ? 'claude' : /^sk-/.test(v) ? 'gpt' : /^AIza/.test(v) ? 'gemini' : '';
  for (const k of active()) { const t = kind(cfg.keys[k]); if (t && t !== k) show('error', 'Nøglen under ' + AI[k].name + ' ligner en nøgle til ' + AI[t].name + '. Er de byttet om?'); }
});
$('wipe').addEventListener('click', () => { stopAll(); cfg.keys = {}; saveCfg(); openSettings(); seats(); status('Nøglerne er slettet'); });
$('btnSet').addEventListener('click', () => { stopAll(); openSettings(); });
$('btnNew').addEventListener('click', () => { stopAll(); history = []; empty(); status('Klar'); });
$('talk').addEventListener('click', () => { audio(); keepAwake(); if (rec) rec.finish(); else { stopAll(); listen(); } });
$('typed').addEventListener('submit', e => { e.preventDefault(); audio(); const t = $('text').value; $('text').value = ''; discuss(t); });

seats(); button(); empty();
if (!active().length) status('Start med Opsætning');

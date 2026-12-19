// Lightpad render engine — WebGL2.
import { HEADER, VERT } from './glsl.js';
import { EFFECTS, NOWRAP } from './effects.js';
import { FluidSim, ParticleSim } from './sims.js';

const FINAL_FS = `#version 300 es
precision highp float;
uniform sampler2D uFrame, uFlash; uniform int uMirror; uniform float uMaster, uEnv, uAspect, uScreen; uniform vec3 uBump;
in vec2 vUv; out vec4 o;
vec2 mirror(vec2 uv){
  if(uMirror == 1) uv.x = uv.x > .5 ? 1. - uv.x : uv.x;
  else if(uMirror == 2) uv.y = uv.y > .5 ? 1. - uv.y : uv.y;
  else if(uMirror == 3){ uv.x = uv.x > .5 ? 1. - uv.x : uv.x; uv.y = uv.y > .5 ? 1. - uv.y : uv.y; }
  else if(uMirror == 4){
    vec2 p = (uv - .5) * vec2(uAspect, 1.); float r = length(p); float a = atan(p.y, p.x);
    float seg = 6.2831853 / 6.; a = mod(a + 3.14159265, seg); a = abs(a - seg * .5) + 3.14159265 - seg * .5;
    p = vec2(cos(a), sin(a)) * r; uv = p / vec2(uAspect, 1.) + .5; }
  return uv;
}
void main(){ vec2 uv = mirror(vUv);
  vec3 c = texture(uFrame, uv).rgb + texture(uFlash, uv).rgb;
  c = c / (1. + max(c - 1., 0.) * .5);     // soft knee so stacked layers don't hard-clip
  c = clamp(c, 0., 1.) * uEnv;
  o = vec4(max(c, uBump) * uMaster * uScreen, 1.); }`;   // bump pads light the whole frame, ignoring the touch envelope

const FEEDBACK_FS = `#version 300 es
precision highp float;
uniform sampler2D uCur, uPrev; uniform float uDecay, uDrift; in vec2 vUv; out vec4 o;
void main(){ vec3 cur = texture(uCur, vUv).rgb; vec3 prev = max(texture(uPrev, vUv - vec2(0., uDrift)).rgb * uDecay - .003 * step(.001, uDecay), 0.);   /* the small subtraction lets the last faint pixels die instead of sticking (half-float rounding) */
  o = vec4(max(cur, prev), 1.); }`;

const BLIT_FS = `#version 300 es
precision highp float;
uniform sampler2D uTex; uniform float uOpacity; in vec2 vUv; out vec4 o;
void main(){ o = vec4(texture(uTex, vUv).rgb * uOpacity, 1.); }`;

// average a cell of the final frame into one pixel (what each LED samples)
const GRID_FS = `#version 300 es
precision highp float;
uniform sampler2D uTex; uniform vec2 uGrid; uniform vec4 uRect; in vec2 vUv; out vec4 o;
void main(){ vec2 cell = floor(vUv * uGrid); vec3 s = vec3(0);
  for(int y = 0; y < 4; y++) for(int x = 0; x < 4; x++){ vec2 f = (vec2(x, y) + .5) / 4.; vec2 q = (cell + mix(vec2(.2), vec2(.8), f)) / uGrid; s += texture(uTex, uRect.xy + q * uRect.zw).rgb; }
  o = vec4(s / 16., 1.); }`;

const BLOCKS_FS = `#version 300 es
precision highp float;
uniform sampler2D uTex; uniform vec2 uGrid; uniform float uGap; in vec2 vUv; out vec4 o;
void main(){ vec2 g = vUv * uGrid; vec2 f = fract(g); vec3 c = texelFetch(uTex, ivec2(floor(g)), 0).rgb;
  float m = step(uGap, f.x) * step(uGap, f.y) * step(f.x, 1. - uGap) * step(f.y, 1. - uGap); o = vec4(c * m, 1.); }`;

// Hexagon view: the whole picture turned into honeycomb cells (each cell = the colour at its centre)
const HEX_FS = `#version 300 es
precision highp float;
uniform sampler2D uTex; uniform float uCells, uGap, uAspect, uMix; in vec2 vUv; out vec4 o;
const vec2 HS = vec2(1., 1.7320508);
void main(){
  float k = uCells; vec2 p = vUv * vec2(uAspect, 1.) * k / uAspect;
  vec2 a = mod(p, HS) - HS * .5; vec2 b = mod(p - HS * .5, HS) - HS * .5;
  vec2 g = dot(a, a) < dot(b, b) ? a : b; vec2 id = p - g;
  vec2 q = abs(g); float d = max(dot(q, normalize(HS)), q.x);   /* .5 at the edge */
  vec3 c = texture(uTex, clamp(id * uAspect / k / vec2(uAspect, 1.), 0., 1.)).rgb;
  float m = 1. - smoothstep(.5 - uGap * .5 - .02, .5 - uGap * .5, d);
  o = vec4(mix(texture(uTex, vUv).rgb, c * m, uMix), 1.); }`;   /* uMix: fades in and out of the honeycomb */

// NDI frame: flipped (top row first after readPixels) and swizzled to BGRA, optionally as solid LED blocks
const NDI_FS = `#version 300 es
precision highp float;
uniform sampler2D uTex, uGridTex; uniform int uBlocks; uniform vec2 uGrid; uniform float uGap, uLevel; in vec2 vUv; out vec4 o;
void main(){ vec2 uv = vec2(vUv.x, 1. - vUv.y); vec3 c;
  if(uBlocks == 1){ vec2 g = uv * uGrid; vec2 f = fract(g); c = texelFetch(uGridTex, ivec2(floor(g)), 0).rgb;
    c *= step(uGap, f.x) * step(uGap, f.y) * step(f.x, 1. - uGap) * step(f.y, 1. - uGap); }
  else c = texture(uTex, uv).rgb;
  c *= uLevel; o = vec4(c.b, c.g, c.r, 1.); }`;

const TEST_FS = `#version 300 es
precision highp float;
uniform vec2 uGrid; uniform float uTime; in vec2 vUv; out vec4 o;
void main(){ vec2 g = floor(vUv * uGrid); float k = mod(g.x + g.y, 2.);
  vec3 c = vec3(0); float band = floor(vUv.x * 6.);
  if(vUv.y > .5){ c = band < 1. ? vec3(1,0,0) : band < 2. ? vec3(0,1,0) : band < 3. ? vec3(0,0,1) : band < 4. ? vec3(1,1,0) : band < 5. ? vec3(0,1,1) : vec3(1); }
  else c = vec3(k);
  float chase = step(abs(g.x - mod(floor(uTime * 8.), uGrid.x)), .5) * step(vUv.y, .5); c = mix(c, vec3(1, 0, 1), chase);
  o = vec4(c, 1.); }`;

export class Engine {
  constructor(canvas){
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true, alpha: false, premultipliedAlpha: false });
    if(!gl) throw new Error('WebGL2 is not available on this device');
    this.gl = gl;
    this.floatOK = !!gl.getExtension('EXT_color_buffer_float');
    gl.getExtension('OES_texture_float_linear');
    this.linearFloat = !!gl.getExtension('OES_texture_float_linear');
    this.quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.programs = new Map();
    this.errors = {};
    this.final = this.makeProgram(VERT, FINAL_FS);
    this.feedback = this.makeProgram(VERT, FEEDBACK_FS);
    this.blit = this.makeProgram(VERT, BLIT_FS);
    this.gridP = this.makeProgram(VERT, GRID_FS);
    this.blocksP = this.makeProgram(VERT, BLOCKS_FS);
    this.hexP = this.makeProgram(VERT, HEX_FS);
    this.testP = this.makeProgram(VERT, TEST_FS);
    this.ndiP = this.makeProgram(VERT, NDI_FS);
    this.sims = {};
    this.gridSize = [0, 0];
    this.gridPixels = new Uint8Array(4);
    this.resize(canvas.width, canvas.height);
  }

  makeProgram(vs, fs){
    const gl = this.gl;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if(!gl.getShaderParameter(s, gl.COMPILE_STATUS)){ const e = gl.getShaderInfoLog(s); gl.deleteShader(s); throw new Error(e); } return s; };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); const u = {};
    for(let i = 0; i < n; i++){ const info = gl.getActiveUniform(p, i); const name = info.name.replace(/\[0\]$/, ''); u[name] = gl.getUniformLocation(p, info.name); }
    return { p, u };
  }

  effectProgram(id){
    if(this.programs.has(id)) return this.programs.get(id);
    const fx = EFFECTS.find(e => e.id === id);
    if(!fx) return null;
    let prog = null;
    try { prog = this.makeProgram(VERT, HEADER + fx.src); }
    catch(err){ this.errors[id] = String(err.message || err); console.warn('Effect', id, err); }
    this.programs.set(id, prog);
    return prog;
  }

  // an effect that isn't built yet: build it in the background (where the GPU driver allows) and skip it until it's ready
  compileSoon(id){
    const gl = this.gl; if(!gl.getExtension('KHR_parallel_shader_compile')) return this.effectProgram(id);
    this._soon = this._soon || new Set(); if(!this._soon.has(id)){ this._soon.add(id); this.warmup([id]); }
    return null; }
  // Compile effects in the background. Uses KHR_parallel_shader_compile when available so the
  // UI never freezes (shader compiles on Windows/ANGLE can take 100 ms+ each).
  warmup(ids, onProgress){
    const gl = this.gl; const par = gl.getExtension('KHR_parallel_shader_compile');
    const todo = ids.filter(id => !this.programs.has(id) && EFFECTS.some(e => e.id === id));
    const total = ids.length; let done = ids.length - todo.length;
    if(!par){
      const step = () => { const t0 = performance.now();
        while(todo.length && performance.now() - t0 < 12){ this.effectProgram(todo.shift()); done++; }
        onProgress && onProgress(done / total, this);
        if(todo.length) requestAnimationFrame(step); };
      step(); return;
    }
    const pending = [];
    const kick = () => { while(todo.length && pending.length < 6){ const id = todo.shift(); const fx = EFFECTS.find(e => e.id === id);
      const p = gl.createProgram(); const mk = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(p, sh); return sh; };
      const vs = mk(gl.VERTEX_SHADER, VERT), fs = mk(gl.FRAGMENT_SHADER, HEADER + fx.src); gl.bindAttribLocation(p, 0, 'aPos'); gl.linkProgram(p);
      pending.push({ id, p, vs, fs }); } };
    const poll = () => {
      kick();
      for(let i = pending.length - 1; i >= 0; i--){ const q = pending[i];
        if(!gl.getProgramParameter(q.p, par.COMPLETION_STATUS_KHR)) continue;
        pending.splice(i, 1); done++;
        if(this.programs.has(q.id)) continue;
        if(!gl.getProgramParameter(q.p, gl.LINK_STATUS)){ this.errors[q.id] = String(gl.getShaderInfoLog(q.fs) || gl.getProgramInfoLog(q.p)); this.programs.set(q.id, null); continue; }
        const n = gl.getProgramParameter(q.p, gl.ACTIVE_UNIFORMS); const u = {};
        for(let k = 0; k < n; k++){ const info = gl.getActiveUniform(q.p, k); u[info.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(q.p, info.name); }
        this.programs.set(q.id, { p: q.p, u });
      }
      onProgress && onProgress(done / total, this);
      if(todo.length || pending.length) requestAnimationFrame(poll);
    };
    poll();
  }

  makeTarget(w, h, float){
    const gl = this.gl; const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const useF = float && this.floatOK;
    gl.texImage2D(gl.TEXTURE_2D, 0, useF ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, useF ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bindTexture(gl.TEXTURE_2D, null);   // never leave a render target bound for sampling (WebGL feedback-loop error)
    return { tex, fb, w, h };
  }
  // per-layer trails: a scratch target and a feedback pair for each layer that uses Trails
  lfbFor(li){ this.lfb = this.lfb || []; let T = this.lfb[li];
    if(!T){ T = this.lfb[li] = { s: this.makeTarget(this.W, this.H, true), a: this.makeTarget(this.W, this.H, true), b: this.makeTarget(this.W, this.H, true), dirty: true }; }
    if(T.dirty){ const gl = this.gl; gl.clearColor(0, 0, 0, 1); [T.a, T.b].forEach(t => { this.target(t); gl.clear(gl.COLOR_BUFFER_BIT); }); T.dirty = false; }
    return T; }
  // scene fade: hand each layer's clock and trails to its ghost slot (100+i), so the old scene keeps moving while it fades out
  beginGhosts(n){ this.endGhosts(); this._ls = this._ls || {}; this.lfb = this.lfb || [];
    for(let i = 0; i < n; i++){ if(this._ls[i]) this._ls[100 + i] = this._ls[i]; delete this._ls[i]; if(this.lfb[i]){ this.lfb[100 + i] = this.lfb[i]; this.lfb[i] = undefined; } } }
  endGhosts(){ if(this._ls) for(const k of Object.keys(this._ls)) if(+k >= 100) delete this._ls[k];
    if(this.lfb) for(let k = 100; k < this.lfb.length; k++){ const T = this.lfb[k]; if(T){ ['s', 'a', 'b'].forEach(x => this.freeTarget(T[x])); this.lfb[k] = undefined; } } }
  freeTarget(t){ if(!t) return; this.gl.deleteTexture(t.tex); this.gl.deleteFramebuffer(t.fb); }

  resize(w, h){
    this.canvas.width = w; this.canvas.height = h; this.W = w; this.H = h;
    ['accum', 'flash', 'fbA', 'fbB', 'finalT'].forEach(k => this.freeTarget(this[k]));
    (this.lfb || []).forEach(T => T && ['s', 'a', 'b'].forEach(k => this.freeTarget(T[k]))); this.lfb = [];
    this.accum = this.makeTarget(w, h, true);
    this.flash = this.makeTarget(w, h, true);
    this.fbA = this.makeTarget(w, h, true);
    this.fbB = this.makeTarget(w, h, true);
    this.finalT = this.makeTarget(w, h, false);
    this.hexT = this.makeTarget(w, h, false);
    this.progT = this.makeTarget(w, h, false); this.hexT2 = this.makeTarget(w, h, false);
    Object.values(this.sims).forEach(s => s.resize && s.resize(w, h));
  }

  setGrid(cols, rows){
    cols = Math.max(1, Math.min(512, cols | 0)); rows = Math.max(1, Math.min(512, rows | 0));
    if(this.gridSize[0] === cols && this.gridSize[1] === rows) return;
    this.freeTarget(this.gridT);
    this.gridT = this.makeTarget(cols, rows, false);
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.gridT.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.gridSize = [cols, rows];
    this.gridPixels = new Uint8Array(cols * rows * 4);
    if(this.fence){ this.gl.deleteSync(this.fence); this.fence = null; }
  }

  // Non-blocking readback of the LED grid via a pixel buffer + fence (one frame of latency, no GPU stall).
  readGridAsync(){
    const gl = this.gl; const [w, h] = this.gridSize; const bytes = w * h * 4;
    if(!this.pbo || this.pboSize !== bytes){ if(this.pbo) gl.deleteBuffer(this.pbo); this.pbo = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, bytes, gl.STREAM_READ); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); this.pboSize = bytes; this.fence = null; }
    if(this.fence){
      const st = gl.clientWaitSync(this.fence, 0, 0);
      if(st === gl.TIMEOUT_EXPIRED) return;                 // previous read still in flight: skip this frame
      gl.deleteSync(this.fence); this.fence = null;
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.gridPixels); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      this.gridFrame = (this.gridFrame || 0) + 1;
    }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
  }

  makeReader(w, h){ const gl = this.gl; const t = this.makeTarget(w, h, false); const pbo = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pbo);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, w * h * 4, gl.STREAM_READ); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    const buf = new Uint8Array(w * h * 4 + 6);   // 6 free bytes in front for the NDI header, so the frame goes out without an extra copy
    return { t, pbo, w, h, fence: null, buf, pixels: buf.subarray(6) }; }
  freeReader(R){ const gl = this.gl; this.freeTarget(R.t); gl.deleteBuffer(R.pbo); if(R.fence) gl.deleteSync(R.fence); }
  readAsync(R){
    const gl = this.gl;
    if(R.fence){ if(gl.clientWaitSync(R.fence, 0, 0) === gl.TIMEOUT_EXPIRED) return; gl.deleteSync(R.fence); R.fence = null;
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, R.pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, R.pixels); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); R.fresh = true; }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, R.pbo); gl.readPixels(0, 0, R.w, R.h, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    R.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
  }

  draw(){ this.gl.drawArrays(this.gl.TRIANGLE_STRIP, 0, 4); }
  target(t){ const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null); gl.viewport(0, 0, t ? t.w : this.W, t ? t.h : this.H); }
  tex(unit, t){ const gl = this.gl; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); }

  setBlend(mode){
    const gl = this.gl; gl.enable(gl.BLEND);
    if(mode === 'max'){ gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); }
    else if(mode === 'screen'){ gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); }   // src + dst·(1−src): safe even when the float buffer is above 1
    else if(mode === 'mask'){ gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.DST_COLOR, gl.ZERO); }
    else { gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE); }
  }

  sim(id){
    if(!this.sims[id]){
      try {
        this.sims[id] = id === 'fluid' ? new FluidSim(this) : new ParticleSim(this);
      } catch(err){ this.errors[id] = String(err.message || err); console.warn(err); this.sims[id] = null; }
    }
    return this.sims[id];
  }

  // s = full frame state from app
  // Prep (preview/program): the look that goes OUT is composed first into progT, then your preview into finalT.
  // Outputs (NDI, DMX, output window) take progT; your screen shows the preview (or the live picture when you look at it).
  render(s){
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    if(s.prog && !s.testPattern){ this.compose(s.prog); this.copyTo(this.finalT, this.progT); }
    this.compose(s);
    this.toScreenAndGrid(s);
  }
  copyTo(a, b){ const gl = this.gl; this.target(b); gl.disable(gl.BLEND); gl.useProgram(this.blit.p); this.tex(0, a.tex); gl.uniform1i(this.blit.u.uTex, 0); gl.uniform1f(this.blit.u.uOpacity, 1); this.draw(); }
  // hand the program's clocks/trails (slots 200+) over to the fading-out ghosts (100+) when Go is pressed
  progToGhosts(n){ this.endGhosts(); this._ls = this._ls || {}; this.lfb = this.lfb || [];
    for(let i = 0; i < n; i++){ if(this._ls[200 + i]) this._ls[100 + i] = this._ls[200 + i]; delete this._ls[200 + i]; if(this.lfb[200 + i]){ this.lfb[100 + i] = this.lfb[200 + i]; this.lfb[200 + i] = undefined; } } }
  editToProg(n){ this.endProg(); this._ls = this._ls || {}; this.lfb = this.lfb || [];
    for(let i = 0; i < n; i++){ if(this._ls[i]) this._ls[200 + i] = this._ls[i]; delete this._ls[i]; if(this.lfb[i]){ this.lfb[200 + i] = this.lfb[i]; this.lfb[i] = undefined; } } }
  endProg(){ if(this._ls) for(const k of Object.keys(this._ls)) if(+k >= 200) delete this._ls[k];
    if(this.lfb) for(let k = 200; k < this.lfb.length; k++){ const T = this.lfb[k]; if(T){ ['s', 'a', 'b'].forEach(x => this.freeTarget(T[x])); this.lfb[k] = undefined; } } }
  compose(s){
    const gl = this.gl;
    if(s.testPattern){
      this.target(this.finalT); gl.disable(gl.BLEND); gl.useProgram(this.testP.p);
      gl.uniform2f(this.testP.u.uGrid, s.grid[0], s.grid[1]); gl.uniform1f(this.testP.u.uTime, s.time); this.draw();
      return;
    }
    // 1) layers → accum / flash
    this.target(this.accum); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
    this.target(this.flash); gl.clear(gl.COLOR_BUFFER_BIT);
    // scene fade: the old scene's layers (slots 100+) keep running while they fade out under the new ones
    const off = s.liOff || 0;   // the program's layers keep their own clocks and trails (slots 200+)
    const list = s.ghosts ? [...s.ghosts.map((L, i) => [100 + i, L]), ...s.layers.entries()] : off ? s.layers.map((L, i) => [off + i, L]) : s.layers.entries();
    for(const [li, L] of list){
      if(!L.on || L.opacity <= 0.001) continue;
      let opacity = L.opacity * (L.hold ? s.anyDown : 1);
      const ak = !L.audio ? [] : Array.isArray(L.audio) ? L.audio : [L.audio === 'lys' ? 'master' : L.audio];
      if(ak.includes('master') && s.audioEnv != null) opacity *= 1 - s.audioDepth + s.audioDepth * s.audioEnv;   // Master on this layer follows the sound (the fader is the ceiling)
      if(opacity <= 0.001) continue;
      const dest = L.hold ? this.flash : this.accum;
      // which fingers drive this layer: all, only this device's ('local') or only the tablet's ('remote')
      const raw = s.touchArrRaw && NOWRAP.has(L.fx);   // Wrap's ghost fingers only for effects that draw each finger on its own
      const ta = L.src === 'local' ? (raw ? s.touchLocalRaw : s.touchLocal) : L.src === 'remote' ? (raw ? s.touchRemoteRaw : s.touchRemote) : raw ? s.touchArrRaw : null;
      s._ta = ta; s._va = raw ? s.velArrRaw : null; s._ra = raw ? s.relArrRaw : null; s._lay = L; s._li = li;
      if(L.fx === 'fluid' || L.fx === 'particles'){
        const sim = this.sim(L.fx); if(!sim) continue;
        const ls = { ...s, ...(ta ? { touchArr: ta } : {}), ...(L.f ? { faders: { ...s.faders, ...L.f } } : {}) };
        sim.step(ls);
        this.target(dest); this.setBlend(L.blend);
        sim.drawTo(dest, opacity, ls);
        continue;
      }
      const P = this.programs.has(L.fx) ? this.programs.get(L.fx) : this.compileSoon(L.fx); if(!P) continue;   // never build a shader in the middle of a frame – that's what froze the browser
      // this layer's own Trails (♪ can drive it too)
      let trL = L.f && L.f.trails != null ? L.f.trails : s.faders.trails;
      if(ak.includes('trails') && s.audioEnv != null) trL *= 1 - s.audioDepth + s.audioDepth * s.audioEnv;
      const own = (this._own || (this._own = new Set(EFFECTS.filter(x => x.ownTrails).map(x => x.id)))).has(L.fx);   // the effect draws its own trails from the fader (fx New Year: only the fireworks smear, never the text)
      const fwTrail = trL; if(own) trL = 0;
      const useT = trL > .001; let LT = null;
      if(useT){ LT = this.lfbFor(li); this.target(LT.s); gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
      else { if(this.lfb && this.lfb[li]) this.lfb[li].dirty = true; this.target(dest); this.setBlend(L.blend); }
      gl.useProgram(P.p); this.setCommon(P.u, s); gl.uniform1f(P.u.uOpacity, opacity); gl.uniform1f(P.u.uClamp, L.blend === 'screen' || L.blend === 'mask' ? 1 : 0);
      if(P.u.uText){ this.tex(3, this.textTex || this.blackTex()); gl.uniform1i(P.u.uText, 3); gl.uniform1f(P.u.uTextAspect, this.textAspect || 8); }
      if(P.u.uCdTex) this.bindCountdown(P.u, s);
      if(P.u.uFwTrail) gl.uniform1f(P.u.uFwTrail, fwTrail);
      if(P.u.uOwlStyle) gl.uniform1f(P.u.uOwlStyle, L.owlStyle || 0);
      if(P.u.uCdTouch) gl.uniform1f(P.u.uCdTouch, L.cdTouch === false ? 0 : 1);
      if(P.u.uCdY) gl.uniform1f(P.u.uCdY, L.cdY ?? .5);
      if(P.u.uNU) gl.uniform1i(P.u.uNU, 0);
      if(P.u.uMedia){ this.updateMedia(); this.tex(2, this.mediaTex || this.blackTex()); gl.uniform1i(P.u.uMedia, 2);
        gl.uniform2f(P.u.uMediaSize, this.mediaW || 1, this.mediaH || 1); gl.uniform1f(P.u.uHasMedia, this.mediaTex ? 1 : 0); }
      this.draw();
      if(useT){
        this.target(LT.b); gl.useProgram(this.feedback.p); this.tex(0, LT.s.tex); this.tex(1, LT.a.tex);
        gl.uniform1i(this.feedback.u.uCur, 0); gl.uniform1i(this.feedback.u.uPrev, 1);
        const pf = Math.pow(trL, 0.12) * 0.995; gl.uniform1f(this.feedback.u.uDecay, Math.pow(pf, Math.min(4, (s.dt || 1 / 60) * 60)));   // same trail length at 60, 120 or 144 Hz
        gl.uniform1f(this.feedback.u.uDrift, 0);   /* pure feedback: trails stay where the light was, no drifting */
        this.draw(); const t = LT.a; LT.a = LT.b; LT.b = t;
        this.target(dest); this.setBlend(L.blend); gl.useProgram(this.blit.p); this.tex(0, LT.a.tex); gl.uniform1i(this.blit.u.uTex, 0); gl.uniform1f(this.blit.u.uOpacity, 1); this.draw();
      }
    }
    gl.disable(gl.BLEND);
    s._lay = null; s._ta = s._va = s._ra = null;
    // 2) trails (feedback)
    const src = this.fbA, dst = this.fbB;
    this.target(dst); gl.useProgram(this.feedback.p);
    this.tex(0, this.accum.tex); this.tex(1, src.tex);
    gl.uniform1i(this.feedback.u.uCur, 0); gl.uniform1i(this.feedback.u.uPrev, 1);
    const tr = 0; /* Trails now live on each layer (above); this pass just copies */ const perFrame = tr <= 0.001 ? 0 : Math.pow(tr, 0.12) * 0.995;
    gl.uniform1f(this.feedback.u.uDecay, perFrame ? Math.pow(perFrame, Math.min(4, (s.dt || 1 / 60) * 60)) : 0);   // same trail length at 60, 120 or 144 Hz
    gl.uniform1f(this.feedback.u.uDrift, (s.faders.flow - 0.5) * 0.004 * tr);
    this.draw();
    this.fbA = dst; this.fbB = src;
    // 3) final
    this.target(this.finalT); gl.useProgram(this.final.p);
    this.tex(0, this.fbA.tex); this.tex(1, this.flash.tex);
    gl.uniform1i(this.final.u.uFrame, 0); gl.uniform1i(this.final.u.uFlash, 1);
    gl.uniform1i(this.final.u.uMirror, s.mirror); gl.uniform1f(this.final.u.uMaster, s.faders.master);
    gl.uniform1f(this.final.u.uEnv, s.env); gl.uniform1f(this.final.u.uAspect, this.W / this.H);
    gl.uniform1f(this.final.u.uScreen, s.screenLevel === undefined ? 1 : s.screenLevel);
    gl.uniform3fv(this.final.u.uBump, s.bump || [0, 0, 0]);
    this.draw();
  }

  toScreenAndGrid(s){
    const gl = this.gl;
    const OUT = s.prog && !s.testPattern ? this.progT : this.finalT;   // what goes out
    // grid sampling
    if(this.gridT){
      this.target(this.gridT); gl.useProgram(this.gridP.p); this.tex(0, OUT.tex);
      gl.uniform1i(this.gridP.u.uTex, 0); gl.uniform2f(this.gridP.u.uGrid, this.gridSize[0], this.gridSize[1]); gl.uniform4f(this.gridP.u.uRect, 0, 0, 1, 1); this.draw();
      if(s.readGrid) this.readGridAsync();
    }
    // extra pixel groups: each samples its own rectangle of the frame
    if(s.readGrid && s.groups && s.groups.length){
      this.groupReaders = this.groupReaders || [];
      s.groups.forEach((g, i) => {
        const cols = Math.max(1, Math.min(512, g.cols | 0)), rows = Math.max(1, Math.min(512, g.rows | 0));
        let R = this.groupReaders[i];
        if(!R || R.w !== cols || R.h !== rows){ if(R) this.freeReader(R); R = this.groupReaders[i] = this.makeReader(cols, rows); }
        this.target(R.t); gl.useProgram(this.gridP.p); this.tex(0, OUT.tex);
        gl.uniform1i(this.gridP.u.uTex, 0); gl.uniform2f(this.gridP.u.uGrid, cols, rows);
        // rect given with y from the top (like the UI); GL textures have y from the bottom
        gl.uniform4f(this.gridP.u.uRect, g.x, 1 - g.y - g.h, g.w, g.h); this.draw();
        this.readAsync(R);
      });
      while(this.groupReaders.length > s.groups.length) this.freeReader(this.groupReaders.pop());
    }
    // hexagon view: honeycomb version of the frame, used for the screen and NDI (DMX keeps the real pixels)
    const hex = (s.hexMix ?? (s.hexView ? 1 : 0)) > .001;
    const hexOf = (src, dst) => { this.target(dst); gl.useProgram(this.hexP.p); this.tex(0, src.tex); gl.uniform1i(this.hexP.u.uTex, 0);
      gl.uniform1f(this.hexP.u.uCells, Math.max(2, s.hexCells || 20)); gl.uniform1f(this.hexP.u.uGap, s.blockGap || 0); gl.uniform1f(this.hexP.u.uAspect, this.W / this.H); gl.uniform1f(this.hexP.u.uMix, s.hexMix ?? 1); this.draw(); return dst; };
    let view = hex ? hexOf(OUT, this.hexT) : OUT;                                   // the outgoing picture
    let screen = OUT === this.finalT ? view : hex ? hexOf(this.finalT, this.hexT2) : this.finalT;   // your preview
    if(s.watchLive) screen = view;
    // NDI frame readback (only when asked: it costs a full-frame GPU→CPU copy)
    if(s.ndi){
      const { w, h } = s.ndi;
      if(!this.ndiR || this.ndiR.w !== w || this.ndiR.h !== h){ if(this.ndiR) this.freeReader(this.ndiR); this.ndiR = this.makeReader(w, h); }
      this.target(this.ndiR.t); gl.useProgram(this.ndiP.p); this.tex(0, view.tex); this.tex(1, this.gridT ? this.gridT.tex : OUT.tex);
      gl.uniform1i(this.ndiP.u.uTex, 0); gl.uniform1i(this.ndiP.u.uGridTex, 1); gl.uniform1i(this.ndiP.u.uBlocks, s.blockView && !hex && this.gridT ? 1 : 0);
      gl.uniform2f(this.ndiP.u.uGrid, this.gridSize[0], this.gridSize[1]); gl.uniform1f(this.ndiP.u.uGap, s.blockGap || 0); gl.uniform1f(this.ndiP.u.uLevel, s.outLevel === undefined ? 1 : s.outLevel);
      this.draw(); this.readAsync(this.ndiR);
    } else if(this.ndiR && !s.ndiActive){ this.freeReader(this.ndiR); this.ndiR = null; }   // keep the reader between NDI frames, free it only when NDI is off
    // to screen: either the smooth frame or solid blocks
    this.target(null);
    if(s.blockView && !hex && this.gridT){
      gl.useProgram(this.blocksP.p); this.tex(0, this.gridT.tex);
      gl.uniform1i(this.blocksP.u.uTex, 0); gl.uniform2f(this.blocksP.u.uGrid, this.gridSize[0], this.gridSize[1]);
      gl.uniform1f(this.blocksP.u.uGap, s.blockGap || 0);
    } else {
      gl.useProgram(this.blit.p); this.tex(0, screen.tex); gl.uniform1i(this.blit.u.uTex, 0); gl.uniform1f(this.blit.u.uOpacity, 1);
    }
    this.draw();
    // Prep: a small picture of what is live, bottom right
    if(OUT !== this.finalT && !s.watchLive){ const pw = Math.round(this.W * .26), ph = Math.round(this.H * .26), m = Math.round(this.W * .012);
      gl.enable(gl.SCISSOR_TEST); gl.scissor(this.W - pw - m - 2, m - 2, pw + 4, ph + 4); gl.clearColor(.9, .15, .1, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.disable(gl.SCISSOR_TEST);
      gl.viewport(this.W - pw - m, m, pw, ph); gl.useProgram(this.blit.p); this.tex(0, view.tex); this.draw(); gl.viewport(0, 0, this.W, this.H); }
  }

  // ── media layer (image or video file) ──
  setMedia(el){
    const gl = this.gl; this.mediaEl = el;
    if(!this.mediaTex) this.mediaTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.mediaTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
    this.mediaW = el.videoWidth || el.naturalWidth || el.width; this.mediaH = el.videoHeight || el.naturalHeight || el.height;
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, el); } catch(e){ console.warn(e); }
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    this.mediaFrame = -1;
  }
  updateMedia(){
    const el = this.mediaEl; if(!el || !(el instanceof HTMLVideoElement) || el.readyState < 2) return;
    if(el.currentTime === this.mediaFrame) return; this.mediaFrame = el.currentTime;
    const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.mediaTex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, el); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    this.mediaW = el.videoWidth; this.mediaH = el.videoHeight;
  }
  setText(str, font){
    const c = document.createElement('canvas'); const h = 256; const x = c.getContext('2d');
    x.font = `800 ${h * .78}px ${font}`; const w = Math.min(8192, Math.max(h, Math.ceil(x.measureText(str + '   ').width)));
    c.width = w; c.height = h; x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
    x.font = `800 ${h * .78}px ${font}`; x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(str + '   ', 0, h * .54);
    const gl = this.gl; if(!this.textTex) this.textTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.textTex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.textAspect = w / h;
  }
  // New Year countdown: the clock text as a texture – red = sharp letters, green = soft glow. Digits get a fixed width so the clock never wobbles.
  setCountdown(str, font){
    if(str === this.cdStr) return; this.cdStr = str;
    const lines = String(str).split('\n'), n = lines.length;
    const h = 256, lh = Math.round(h * .92), pad = Math.round(h * .3), c = this._cdC || (this._cdC = document.createElement('canvas')), x = c.getContext('2d');
    const F = `700 ${Math.round(h * .9)}px ${font}`; x.font = F;
    const dw = Math.max(...'0123456789'.split('').map(d => x.measureText(d).width));
    const adv = ch => /[0-9]/.test(ch) ? dw : x.measureText(ch).width;
    const lw = lines.map(l => [...l].reduce((a, ch) => a + adv(ch), 0)), tw = Math.max(...lw);
    const H = h + lh * (n - 1);
    c.width = Math.min(8192, Math.ceil(tw + pad * 2)); c.height = H;
    x.font = F; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillStyle = '#000'; x.fillRect(0, 0, c.width, H);
    const draw = () => lines.forEach((l, k) => { let px = (c.width - lw[k]) / 2; for(const ch of l){ const a = adv(ch); x.fillText(ch, px + a / 2, h * .53 + lh * k); px += a; } });   // every line centred
    x.save(); x.shadowColor = '#00ff00'; x.shadowBlur = h * .12; x.fillStyle = '#00ff00'; draw(); draw(); x.restore();
    x.globalCompositeOperation = 'lighter'; x.fillStyle = '#ff0000'; draw(); x.globalCompositeOperation = 'source-over';
    const gl = this.gl; if(!this.cdTex) this.cdTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.cdTex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.cdAspect = c.width / H; this.cdLines = n;
  }
  bindCountdown(u, s){ const gl = this.gl, cd = s.cd || { left: 8.6, fade: 1 };
    this.tex(4, this.cdTex || this.blackTex()); gl.uniform1i(u.uCdTex, 4); gl.uniform1f(u.uCdAspect, this.cdAspect || 4);
    gl.uniform1f(u.uCdLeft, cd.left); gl.uniform1f(u.uCdFade, cd.fade); if(u.uCdLines) gl.uniform1f(u.uCdLines, this.cdLines || 1); }
  blackTex(){ if(!this._black){ const gl = this.gl; this._black = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this._black);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255])); } return this._black; }

  // render a single effect into a small image (for the effect browser)
  thumb(id, s, w = 160, h = 90){
    const P = this.effectProgram(id); if(!P) return null;
    const gl = this.gl; const t = this.makeTarget(w, h, false);
    gl.bindVertexArray(this.vao); this.target(t); gl.disable(gl.BLEND);
    const W = this.W, H = this.H; this.W = w; this.H = h;
    gl.useProgram(P.p); this.setCommon(P.u, s); gl.uniform1f(P.u.uOpacity, 1);
    if(P.u.uText){ this.tex(3, this.textTex || this.blackTex()); gl.uniform1i(P.u.uText, 3); gl.uniform1f(P.u.uTextAspect, this.textAspect || 8); }
    if(P.u.uCdTex) this.bindCountdown(P.u, s);
    if(P.u.uFwTrail) gl.uniform1f(P.u.uFwTrail, .55);
    if(P.u.uCdY) gl.uniform1f(P.u.uCdY, .5); if(P.u.uCdTouch) gl.uniform1f(P.u.uCdTouch, 1); if(P.u.uNU) gl.uniform1i(P.u.uNU, 0);
    if(P.u.uMedia){ this.tex(2, this.mediaTex || this.blackTex()); gl.uniform1i(P.u.uMedia, 2); gl.uniform2f(P.u.uMediaSize, this.mediaW || 1, this.mediaH || 1); gl.uniform1f(P.u.uHasMedia, this.mediaTex ? 1 : 0); }
    this.draw();
    this.W = W; this.H = H;
    const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
    this.freeTarget(t);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); const img = x.createImageData(w, h);
    for(let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
    x.putImageData(img, 0, 0); return c.toDataURL('image/jpeg', .8);
  }

  // one clock per layer (by slot index, so it survives layers being re-sent from the tablet)
  layerClock(s){
    const key = s._lay ? s._li : 'g'; this._ls = this._ls || {}; const st = this._ls[key] || (this._ls[key] = {});
    const src = s._lay && s._lay.f ? { ...s.faders, ...s._lay.f } : s.faders;
    // faders glide (≈0.12 s) and time is integrated once per frame, so moving Speed or Flow never makes the maths jump
    if(s.time !== st.lt){
      const dt = Math.min(Math.max(s.time - (st.lt ?? s.time), 0), .1); st.lt = s.time;
      const fxNow = s._lay ? s._lay.fx : null; if(st.fx !== fxNow){ st.fx = fxNow; st.sm = null; st.tS = st.fT = st.f1 = st.fr = st.sp = 0; }   // a new effect (or scene) starts fresh at its own values, no glide from the old one
      const sm = st.sm || (st.sm = { ...src }); const k = 1 - Math.exp(-dt / .12);
      for(const key of ['size', 'heat', 'flow', 'speed', 'density']) sm[key] += (src[key] - sm[key]) * (dt > 0 ? k : 1);
      // Vækst: pulses are born every 2, 1, ½ … beats; integrated, then gently pulled back onto the beat so it never jumps
      const bNow = (s.beatCount || 0) + (s.beat || 0), gr = [.25, .5, 1, 2, 4][Math.round(sm.speed * 4)];
      if(st.gb == null || st.lb == null){ st.gb = bNow * gr; st.lb = bNow; }
      const dB = bNow - st.lb; st.lb = bNow; st.gb += (dB > 0 && dB < 2 ? dB : 0) * gr;
      let off = bNow * gr - st.gb; off -= Math.round(off); st.gb += off * Math.min(1, dt * 1.5);
      st.fr = (st.fr || 0) + dt * (sm.flow - .5); st.sp = (st.sp || 0) + dt * (sm.speed - .5) * 2;
      const rate = .25 + sm.speed * 1.75; st.tS = (st.tS || 0) + dt * rate; st.fT = (st.fT || 0) + dt * rate * (sm.flow - .5); st.f1 = (st.f1 || 0) + dt * rate * sm.flow;
    }
    return st;
  }

  setCommon(u, s){
    const gl = this.gl;
    gl.uniform2f(u.uRes, this.W, this.H);
    gl.uniform1f(u.uTime, s.time);
    gl.uniform1f(u.uBeat, s.beat); gl.uniform1f(u.uBar, s.bar); gl.uniform1f(u.uBpm, s.bpm); gl.uniform1f(u.uBeatCount, s.beatCount);
    if(u.uT) gl.uniform4fv(u.uT, s._ta || s.touchArr);
    if(u.uV) gl.uniform2fv(u.uV, s._va || s.velArr);
    if(u.uR && s.relArr) gl.uniform2fv(u.uR, s._ra || s.relArr);
    gl.uniform1i(u.uTN, 10);
    gl.uniform3fv(u.uLow, s.palette[0]); gl.uniform3fv(u.uMid, s.palette[1]); gl.uniform3fv(u.uHigh, s.palette[2]);
    // every layer has its own faders: they glide (≈0.12 s) and its time is integrated once per frame, so turning Speed or Flow never makes the maths jump
    const st = this.layerClock(s);
    let f = st.sm;
    const la = s._lay && s._lay.audio; const ak = !la ? [] : Array.isArray(la) ? la : [la === 'lys' ? 'master' : la];
    if(ak.length && s.audioEnv != null){   // per-layer sound: the fader is the ceiling, the music moves it between (1 − depth) and full
      const d = s.audioDepth; f = { ...f }; for(const k of ak) if(k !== 'master' && k in f) f[k] = f[k] * (1 - d + d * s.audioEnv); }
    gl.uniform1f(u.uSize, f.size); gl.uniform1f(u.uHeat, f.heat); gl.uniform1f(u.uFlow, f.flow);
    gl.uniform1f(u.uSpeed, f.speed); gl.uniform1f(u.uDensity, f.density);
    if(u.uPulse){ this._pulse = this._pulse || new Set(EFFECTS.filter(x => x.pulse).map(x => x.id)); gl.uniform1f(u.uPulse, s._lay && this._pulse.has(s._lay.fx) ? f.speed * 2 : 1); }
    if(u.uGB){ gl.uniform1f(u.uGB, st.gb || 0); gl.uniform1f(u.uFR, st.fr || 0); }
    if(u.uSP) gl.uniform1f(u.uSP, st.sp || 0);
    if(u.uTS){ gl.uniform1f(u.uTS, st.tS || 0); gl.uniform1f(u.uFT, st.fT || 0); gl.uniform1f(u.uF1, st.f1 || 0); }
    if(u.uSeed) gl.uniform1f(u.uSeed, 0);
  }
}

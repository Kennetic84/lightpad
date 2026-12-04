// Simulation effects: GPU fluid (stable fluids) and GPU particles.
import { VERT } from './glsl.js';

const PRE = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 vUv; out vec4 o;
uniform vec2 uTexel;
`;

const SPLAT = PRE + `uniform sampler2D uTarget; uniform float uAspect, uRadius; uniform vec2 uPoint; uniform vec3 uColor;
void main(){ vec2 p = vUv - uPoint; p.x *= uAspect; vec3 s = exp(-dot(p, p) / uRadius) * uColor; o = vec4(texture(uTarget, vUv).xyz + s, 1.); }`;

const ADVECT = PRE + `uniform sampler2D uVel, uSrc; uniform float uDt, uDiss;
void main(){ vec2 c = vUv - uDt * texture(uVel, vUv).xy * uTexel; o = vec4(texture(uSrc, c).xyz / (1. + uDiss * uDt), 1.); }`;

const DIVERGENCE = PRE + `uniform sampler2D uVel;
void main(){ float L = texture(uVel, vUv - vec2(uTexel.x, 0)).x, R = texture(uVel, vUv + vec2(uTexel.x, 0)).x;
  float B = texture(uVel, vUv - vec2(0, uTexel.y)).y, T = texture(uVel, vUv + vec2(0, uTexel.y)).y;
  vec2 C = texture(uVel, vUv).xy;
  if(vUv.x - uTexel.x < 0.) L = -C.x; if(vUv.x + uTexel.x > 1.) R = -C.x; if(vUv.y + uTexel.y > 1.) T = -C.y; if(vUv.y - uTexel.y < 0.) B = -C.y;
  o = vec4(.5 * (R - L + T - B), 0, 0, 1); }`;

const CURL = PRE + `uniform sampler2D uVel;
void main(){ float L = texture(uVel, vUv - vec2(uTexel.x, 0)).y, R = texture(uVel, vUv + vec2(uTexel.x, 0)).y;
  float B = texture(uVel, vUv - vec2(0, uTexel.y)).x, T = texture(uVel, vUv + vec2(0, uTexel.y)).x; o = vec4(.5 * (R - L - T + B), 0, 0, 1); }`;

const VORT = PRE + `uniform sampler2D uVel, uCurl; uniform float uCurlAmt, uDt;
void main(){ float L = texture(uCurl, vUv - vec2(uTexel.x, 0)).x, R = texture(uCurl, vUv + vec2(uTexel.x, 0)).x;
  float B = texture(uCurl, vUv - vec2(0, uTexel.y)).x, T = texture(uCurl, vUv + vec2(0, uTexel.y)).x, C = texture(uCurl, vUv).x;
  vec2 f = .5 * vec2(abs(T) - abs(B), abs(R) - abs(L)); f /= length(f) + .0001; f *= uCurlAmt * C; f.y *= -1.;
  vec2 v = texture(uVel, vUv).xy + f * uDt; o = vec4(clamp(v, -1000., 1000.), 0, 1); }`;

const PRESSURE = PRE + `uniform sampler2D uP, uDiv;
void main(){ float L = texture(uP, vUv - vec2(uTexel.x, 0)).x, R = texture(uP, vUv + vec2(uTexel.x, 0)).x;
  float B = texture(uP, vUv - vec2(0, uTexel.y)).x, T = texture(uP, vUv + vec2(0, uTexel.y)).x;
  o = vec4((L + R + B + T - texture(uDiv, vUv).x) * .25, 0, 0, 1); }`;

const GRAD = PRE + `uniform sampler2D uP, uVel;
void main(){ float L = texture(uP, vUv - vec2(uTexel.x, 0)).x, R = texture(uP, vUv + vec2(uTexel.x, 0)).x;
  float B = texture(uP, vUv - vec2(0, uTexel.y)).x, T = texture(uP, vUv + vec2(0, uTexel.y)).x;
  vec2 v = texture(uVel, vUv).xy - vec2(R - L, T - B); o = vec4(v, 0, 1); }`;

const SCALE = PRE + `uniform sampler2D uSrc; uniform float uK; void main(){ o = vec4(texture(uSrc, vUv).xyz * uK, 1.); }`;

const DYE_OUT = PRE + `uniform sampler2D uSrc; uniform float uOpacity;
void main(){ vec3 c = texture(uSrc, vUv).rgb; c = c / (1. + max(c - 1., 0.)); o = vec4(c * uOpacity, 1.); }`;

function palAt(pal, t){
  t = Math.min(1, Math.max(0, t));
  const [a, b, k] = t < 0.5 ? [pal[0], pal[1], t * 2] : [pal[1], pal[2], t * 2 - 1];
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

export class FluidSim {
  constructor(E){
    if(!E.floatOK) throw new Error('Fluid needs float render targets (EXT_color_buffer_float)');
    this.E = E; const mk = fs => E.makeProgram(VERT, fs);
    this.P = { splat: mk(SPLAT), advect: mk(ADVECT), div: mk(DIVERGENCE), curl: mk(CURL), vort: mk(VORT), press: mk(PRESSURE), grad: mk(GRAD), scale: mk(SCALE), out: mk(DYE_OUT) };
    this.resize(E.W, E.H);
    this.lastT = 0;
  }
  dbl(w, h){ const E = this.E; return { r: E.makeTarget(w, h, true), w: E.makeTarget(w, h, true), swap(){ const t = this.r; this.r = this.w; this.w = t; } }; }
  resize(W, H){
    const E = this.E; const free = d => { if(d){ E.freeTarget(d.r); E.freeTarget(d.w); } };
    free(this.vel); free(this.dye); free(this.p); E.freeTarget(this.divT); E.freeTarget(this.curlT);
    const sw = Math.max(64, Math.round(W / 6)), sh = Math.max(36, Math.round(H / 6));
    const dw = Math.round(W / 2), dh = Math.round(H / 2);
    this.sw = sw; this.sh = sh; this.dw = dw; this.dh = dh;
    this.vel = this.dbl(sw, sh); this.p = this.dbl(sw, sh); this.dye = this.dbl(dw, dh);
    this.divT = E.makeTarget(sw, sh, true); this.curlT = E.makeTarget(sw, sh, true);
  }
  run(P, target, setup){ const E = this.E, gl = E.gl; gl.useProgram(P.p); E.target(target); setup(P.u); E.draw(); }
  step(s){
    const E = this.E, gl = E.gl; gl.disable(gl.BLEND);
    const dt = Math.min(0.033, s.dt) * (0.006 + Math.pow(s.faders.speed, 2) * 0.5);   // Speed: from almost frozen up to ¼ of the old top speed (curved so the slow end has room)
    const texel = (w, h) => [1 / w, 1 / h];
    const aspect = E.W / E.H; const f = s.faders;
    // splats from touches
    for(let i = 0; i < 10; i++){
      const am = s.touchArr[i * 4 + 2]; if(am < 0.01 || !s.touchDown[i]) continue;
      const x = s.touchArr[i * 4], y = s.touchArr[i * 4 + 1];
      let vx = s.velArr[i * 2], vy = s.velArr[i * 2 + 1];
      const idle = Math.hypot(vx, vy) < 0.02; // keep a gentle push even when the finger rests
      if(idle){ vx = Math.cos(s.time * 2 + i) * 0.15; vy = Math.sin(s.time * 2.3 + i) * 0.15; }
      const force = 6000 * (0.3 + f.flow);
      const rad = (0.0008 + f.size * f.size * 0.02) / 4;
      this.run(this.P.splat, this.vel.w, u => { E.tex(0, this.vel.r.tex); gl.uniform1i(u.uTarget, 0); gl.uniform1f(u.uAspect, aspect);
        gl.uniform2f(u.uPoint, x, y); gl.uniform3f(u.uColor, vx * force * 0.01 * this.sw, vy * force * 0.01 * this.sh, 0); gl.uniform1f(u.uRadius, rad); });
      this.vel.swap();
      const c = palAt(s.palette, 0.5 + 0.5 * Math.sin(s.time * 0.7 + i * 1.7) + (f.heat - 0.5) * 0.6);
      const k = (idle ? 0.12 : 0.5) * am;
      this.run(this.P.splat, this.dye.w, u => { E.tex(0, this.dye.r.tex); gl.uniform1i(u.uTarget, 0); gl.uniform1f(u.uAspect, aspect);
        gl.uniform2f(u.uPoint, x, y); gl.uniform3f(u.uColor, c[0] * k, c[1] * k, c[2] * k); gl.uniform1f(u.uRadius, rad * 1.5); });
      this.dye.swap();
    }
    const tx = texel(this.sw, this.sh);
    this.run(this.P.curl, this.curlT, u => { E.tex(0, this.vel.r.tex); gl.uniform1i(u.uVel, 0); gl.uniform2fv(u.uTexel, tx); });
    this.run(this.P.vort, this.vel.w, u => { E.tex(0, this.vel.r.tex); E.tex(1, this.curlT.tex); gl.uniform1i(u.uVel, 0); gl.uniform1i(u.uCurl, 1);
      gl.uniform1f(u.uCurlAmt, 5 + f.flow * 40); gl.uniform1f(u.uDt, dt); gl.uniform2fv(u.uTexel, tx); });
    this.vel.swap();
    this.run(this.P.div, this.divT, u => { E.tex(0, this.vel.r.tex); gl.uniform1i(u.uVel, 0); gl.uniform2fv(u.uTexel, tx); });
    this.run(this.P.scale, this.p.w, u => { E.tex(0, this.p.r.tex); gl.uniform1i(u.uSrc, 0); gl.uniform1f(u.uK, 0.8); });
    this.p.swap();
    for(let i = 0; i < 20; i++){
      this.run(this.P.press, this.p.w, u => { E.tex(0, this.p.r.tex); E.tex(1, this.divT.tex); gl.uniform1i(u.uP, 0); gl.uniform1i(u.uDiv, 1); gl.uniform2fv(u.uTexel, tx); });
      this.p.swap();
    }
    this.run(this.P.grad, this.vel.w, u => { E.tex(0, this.p.r.tex); E.tex(1, this.vel.r.tex); gl.uniform1i(u.uP, 0); gl.uniform1i(u.uVel, 1); gl.uniform2fv(u.uTexel, tx); });
    this.vel.swap();
    this.run(this.P.advect, this.vel.w, u => { E.tex(0, this.vel.r.tex); E.tex(1, this.vel.r.tex); gl.uniform1i(u.uVel, 0); gl.uniform1i(u.uSrc, 1);
      gl.uniform1f(u.uDt, dt); gl.uniform1f(u.uDiss, 0.2); gl.uniform2fv(u.uTexel, tx); });
    this.vel.swap();
    this.run(this.P.advect, this.dye.w, u => { E.tex(0, this.vel.r.tex); E.tex(1, this.dye.r.tex); gl.uniform1i(u.uVel, 0); gl.uniform1i(u.uSrc, 1);
      gl.uniform1f(u.uDt, dt); gl.uniform1f(u.uDiss, 0.2 + (1 - f.density) * 3); gl.uniform2fv(u.uTexel, tx); });
    this.dye.swap();
  }
  drawTo(dest, opacity){
    const E = this.E, gl = E.gl; E.target(dest); gl.useProgram(this.P.out.p);
    E.tex(0, this.dye.r.tex); gl.uniform1i(this.P.out.u.uSrc, 0); gl.uniform1f(this.P.out.u.uOpacity, opacity); E.draw();
  }
}

// ── Particles ──
const P_UPDATE = PRE + `uniform sampler2D uState; uniform vec4 uT[10]; uniform float uTime, uDt, uFlow, uDensity, uSpeed, uAspect, uBeat;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec2 curl(vec2 p){ float e = .01; float n1 = sin(p.y * 3. + uTime * .3) + cos(p.x * 2.1 - uTime * .2);
  float a = sin((p.y + e) * 3. + uTime * .3) + cos(p.x * 2.1 - uTime * .2) - n1; float b = sin(p.y * 3. + uTime * .3) + cos((p.x + e) * 2.1 - uTime * .2) - n1; return vec2(a, -b) / e; }
void main(){ vec4 s = texture(uState, vUv); vec2 p = s.xy, v = s.zw; float id = h(vUv * 917.);
  vec2 acc = curl(p * 2. + id) * .02 * (.3 + uFlow);
  float best = 1e3; vec2 tgt = vec2(-1); int alive = 0;
  for(int i = 0; i < 10; i++){ if(uT[i].z < .01) continue; alive++; vec2 d = (uT[i].xy - p) * vec2(uAspect, 1.); float L = length(d);
    acc += normalize(d + 1e-5) * uT[i].z * (.6 + uFlow * 2.) / (L * 4. + .3);
    acc += vec2(-d.y, d.x) / (L * L * 30. + .3) * uT[i].z * .6 * (uFlow - .3); if(L < best){ best = L; tgt = uT[i].xy; } }
  acc.y += (1. - uBeat) * 0. ;
  v = v * (1. - uDt * (1.2 - uFlow * .8)) + acc * uDt;
  p += v * uDt * (.4 + uSpeed * 1.6) / vec2(uAspect, 1.);
  // respawn: out of bounds, or randomly (rate grows with density) at a touch
  float r = h(vUv + fract(uTime * .13));
  bool out_ = p.x < -.05 || p.x > 1.05 || p.y < -.05 || p.y > 1.05;
  if(out_ || r < uDt * (.05 + uDensity * .8)){
    if(alive > 0 && tgt.x >= 0.){ float a = h(vUv + uTime) * 6.283; float rr = h(vUv.yx + uTime) * .03; p = tgt + vec2(cos(a), sin(a)) * rr; v = vec2(cos(a), sin(a)) * .3; }
    else { p = vec2(h(vUv + uTime * .7), h(vUv.yx + uTime * .3)); v = vec2(0); } }
  o = vec4(p, v); }`;

const P_VERT = `#version 300 es
precision highp float; uniform sampler2D uState; uniform int uSide; uniform float uSize; uniform float uCount; out float vSp; out float vId;
void main(){ int i = gl_VertexID; if(float(i) >= uCount){ gl_Position = vec4(2.,2.,0.,1.); gl_PointSize = 0.; return; }
  vec4 s = texelFetch(uState, ivec2(i % uSide, i / uSide), 0);
  gl_Position = vec4(s.xy * 2. - 1., 0., 1.); gl_PointSize = uSize; vSp = length(s.zw); vId = fract(float(i) * .6180339); }`;
const P_FRAG = `#version 300 es
precision highp float; uniform vec3 uLow, uMid, uHigh; uniform float uOpacity, uHeat; in float vSp; in float vId; out vec4 o;
vec3 pal(float t){ t = clamp(t + (uHeat - .5) * .7, 0., 1.); return t < .5 ? mix(uLow, uMid, t * 2.) : mix(uMid, uHigh, t * 2. - 1.); }
void main(){ vec2 c = gl_PointCoord - .5; float a = smoothstep(.5, .0, length(c)); o = vec4(pal(clamp(vSp * .8 + vId * .3, 0., 1.)) * a * uOpacity * .35, 1.); }`;

export class ParticleSim {
  constructor(E){
    if(!E.floatOK) throw new Error('Particles needs float render targets (EXT_color_buffer_float)');
    this.E = E; const gl = E.gl;
    this.side = 256; this.count = this.side * this.side;
    this.update = E.makeProgram(VERT, P_UPDATE);
    this.draw = E.makeProgram(P_VERT, P_FRAG);
    const mk = () => { const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      const data = new Float32Array(this.count * 4);
      for(let i = 0; i < this.count; i++){ data[i * 4] = Math.random(); data[i * 4 + 1] = Math.random(); }
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, this.side, this.side, 0, gl.RGBA, gl.FLOAT, data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Float32 framebuffer not supported');
      return { tex, fb, w: this.side, h: this.side }; };
    this.a = mk(); this.b = mk();
    this.emptyVao = gl.createVertexArray();
  }
  step(s){
    const E = this.E, gl = E.gl; gl.disable(gl.BLEND);
    const u = this.update.u; gl.useProgram(this.update.p); E.target(this.b);
    E.tex(0, this.a.tex); gl.uniform1i(u.uState, 0); gl.uniform4fv(u.uT, s.touchArr);
    gl.uniform1f(u.uTime, s.time); gl.uniform1f(u.uDt, Math.min(0.033, s.dt)); gl.uniform1f(u.uFlow, s.faders.flow);
    gl.uniform1f(u.uDensity, s.faders.density); gl.uniform1f(u.uSpeed, s.faders.speed); gl.uniform1f(u.uAspect, E.W / E.H); gl.uniform1f(u.uBeat, s.beat);
    E.draw(); const t = this.a; this.a = this.b; this.b = t;
  }
  drawTo(dest, opacity, s){
    const E = this.E, gl = E.gl; E.target(dest);
    const u = this.draw.u; gl.useProgram(this.draw.p); gl.bindVertexArray(this.emptyVao);
    E.tex(0, this.a.tex); gl.uniform1i(u.uState, 0); gl.uniform1i(u.uSide, this.side);
    gl.uniform1f(u.uSize, 1 + s.faders.size * 10 * (E.H / 720)); gl.uniform1f(u.uCount, Math.round(this.count * (0.15 + s.faders.density * 0.85)));
    gl.uniform3fv(u.uLow, s.palette[0]); gl.uniform3fv(u.uMid, s.palette[1]); gl.uniform3fv(u.uHigh, s.palette[2]);
    gl.uniform1f(u.uOpacity, opacity); gl.uniform1f(u.uHeat, s.faders.heat);
    gl.drawArrays(gl.POINTS, 0, this.count);
    gl.bindVertexArray(E.vao);
  }
}

// Shared GLSL header for every effect shader.
// All effects implement:  vec3 fx(vec2 uv)   uv: 0..1, aspect available via A
export const HEADER = /* glsl */`#version 300 es
precision highp float;
uniform vec2 uRes;
uniform float uTime, uBeat, uBar, uBpm, uBeatCount;
uniform float uPulse;   // how hard the beat flash hits (the Puls fader on effects that don't use Speed; 1 elsewhere)
uniform float uTS, uFT, uF1, uGB, uFR, uSP;   // uSP = ∫(Speed − .5)·2 dt: stands still in the middle, forward up, backward down
   // uGB = beat clock at the Vækst rate (½…4× tempo), uFR = ∫(Flow − .5) dt for turning   // time integrated on the CPU, so turning Speed/Flow glides instead of jumping
uniform vec4 uT[10];      // x, y (0..1, y up), amount 0..1, age seconds
uniform vec2 uV[10];      // velocity per touch (uv/s)
uniform vec2 uR[10];      // two-shot: x = seconds since release (-1 while held), y = hold length
uniform int uTN;          // number of slots in use
uniform vec3 uLow, uMid, uHigh;
uniform float uSize, uHeat, uFlow, uSpeed, uDensity;
uniform float uOpacity, uSeed, uClamp;
in vec2 vUv;
out vec4 outColor;

#define PI 3.14159265
#define TAU 6.2831853
float A;          // aspect ratio
float T;          // scaled time
float FT;         // ∫(Flow − .5) dT: use instead of (uFlow - .5) * T
float F1;         // ∫Flow dT: use instead of uFlow * T

vec3 pal(float t){
  t = clamp(t + (uHeat - .5) * .7, 0., 1.);
  return t < .5 ? mix(uLow, uMid, t * 2.) : mix(uMid, uHigh, t * 2. - 1.);
}
// smoothstep that is also defined when a > b (the GLSL builtin is undefined then)
float gPh(){ return fract(uGB); }             // 0..1 between two new pulses
float gN(){ return floor(uGB); }              // which pulse
float gKick(float k){ return exp(-fract(uGB) * k) * uPulse; }
float ss(float a, float b, float x){ float t = clamp((x - a) / (b - a), 0., 1.); return t * t * (3. - 2. * t); }
float h11(float p){ p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec2 h22(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), u.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p){ float v = 0., a = .5; for(int i = 0; i < 5; i++){ v += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return v; }
vec2 asp(vec2 uv){ return vec2(uv.x * A, uv.y); }
vec2 tp(int i){ return asp(uT[i].xy); }
float tamt(int i){ return uT[i].z; }
float tage(int i){ return uT[i].w; }
float sdSeg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0., 1.); return length(pa - ba * h); }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
// beat envelope: 1 at the beat, decays
float kick(float k){ return exp(-uBeat * k) * uPulse; }
// nearest touch: distance in .x, amount in .y, index in .z. Blended softly between fingers (weighted by how far and how strong
// each is), so a finger that is just landing or fading grows its own area smoothly instead of cutting a hard line through the light
vec3 nearest(vec2 p){
  float best = -1e9, id = 0., any = 0.;
  for(int i = 0; i < 10; i++){ if(i >= uTN) break; if(uT[i].z <= .001) continue;
    float lw = 4. * log(uT[i].z) - 24. * length(p - tp(i)); if(lw > best){ best = lw; id = float(i); } any = 1.; }
  if(any < .5) return vec3(1e3, 0., 0.);
  float sw = 0., sd = 0., sa = 0.;
  for(int i = 0; i < 10; i++){ if(i >= uTN) break; if(uT[i].z <= .001) continue;
    float di = length(p - tp(i)); float w = exp(4. * log(uT[i].z) - 24. * di - best); sw += w; sd += w * di; sa += w * uT[i].z; }
  return vec3(sd / sw, sa / sw, id);
}
// how close x (or y, in aspect units) is to the nearest finger, 0..1 – every finger lights its own area instead of the middle between them
float nearX(float x, float k){ float v = 0.; for(int i = 0; i < 10; i++){ if(i >= uTN) break; v = max(v, exp(-abs(x - uT[i].x * A) * k) * uT[i].z); } return v; }
float nearY(float y, float k){ float v = 0.; for(int i = 0; i < 10; i++){ if(i >= uTN) break; v = max(v, exp(-abs(y - uT[i].y) * k) * uT[i].z); } return v; }
float anyTouch(){ float s = 0.; for(int i = 0; i < 10; i++){ if(i >= uTN) break; s = max(s, uT[i].z); } return s; }
// centroid of active touches (aspect space); falls back to centre
vec2 tcenter(){
  vec2 c = vec2(0); float w = 0.;
  for(int i = 0; i < 10; i++){ if(i >= uTN) break; c += tp(i) * uT[i].z; w += uT[i].z; }
  return w > .001 ? c / w : vec2(.5 * A, .5);
}
vec3 fx(vec2 uv);
void main(){
  A = uRes.x / uRes.y;
  T = uTS; FT = uFT; F1 = uF1;
  vec3 c = max(fx(vUv), 0.); if(uClamp > .5) c = min(c, 1.);   // screen/mask need 0..1
  outColor = vec4(c * uOpacity, 1.);
}
`;

export const VERT = /* glsl */`#version 300 es
in vec2 aPos; out vec2 vUv;
void main(){ vUv = aPos * .5 + .5; gl_Position = vec4(aPos, 0., 1.); }
`;

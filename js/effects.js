// Effect library. Each effect is a GLSL body defining  vec3 fx(vec2 uv).
// Helpers come from glsl.js: pal(t), noise, fbm, tp(i), tamt(i), tage(i), nearest(p), kick(k), T, A ...
// cat: touch | beat | pixel | wash | sim
// flash: true => intended as a two-shot "hold while touched" look (no tail)

const LOOP = (body) => `for(int i = 0; i < 10; i++){ if(i >= uTN) break; float am = uT[i].z; if(am <= .001) continue; vec2 q = tp(i); float ag = uT[i].w; ${body} }`;

const SHAPE_RIPPLE = (shapeExpr) => `
float polyR(vec2 p, float n){ float a = atan(p.x, p.y) + PI; float r = TAU / n; return cos(floor(.5 + a / r) * r - a) * length(p); }
float starR(vec2 p){ float a = atan(p.y, p.x); return length(p) * (1. + .38 * cos(5. * a)) / 1.38; }
float shapeR(vec2 p, float k){ ${shapeExpr} }
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0);
  float N = 2. + floor(uDensity * 6.);            // rings alive at once
  float gap = .06 + uSize * .35;                    // distance between rings
  float w = .004 + uSize * .012;                    // line width
  for(int i = 0; i < 10; i++){ if(i >= uTN) break; float am = uT[i].z; if(am <= .001) continue; vec2 q = tp(i);
    for(int k = 0; k < 8; k++){ if(float(k) >= N) break;
      float age = gPh() + float(k);                 // a new ring is born at the Vækst rate (on the beat)
      float born = gN() - float(k);
      vec2 d = (p - q) * rot(uFR * 2. + born * .35 * (uFlow - .5));
      float r = shapeR(d, born) - age * gap;
      float line = exp(-abs(r) / w) + .35 * exp(-abs(r) / (w * 6.));
      float fade = (1. - age / N) * (k == 0 ? 1. + 1.5 * gKick(6.) : 1.);
      c += pal(1. - age / N * .8) * line * max(fade, 0.) * am; } }
  return c; }`;

// Techno bank: runs by itself on the beat (no fingers needed); fingers move the centre if you touch
const TK = `
vec2 ctr(){ return anyTouch() > .01 ? tcenter() : vec2(A * .5, .5); }
float beats(){ return uBeatCount + uBeat; }
`;

// Laser bank: crisp thin lines on black, built for a projector. Thickness from Størrelse.
const LZ = TK + `
float polyR(vec2 p, float n){ float a = atan(p.x, p.y) + PI; float r = TAU / n; return cos(floor(.5 + a / r) * r - a) * length(p); }
float lw(){ return .0015 + uSize * .012; }
float beam(float d, float w){ d = abs(d); return ss(w, w * .25, d) * 1.3 + exp(-d / (w * 5.)) * .25; }
float trail(float d){ return d < 0. ? exp(d * 7.) * .35 : 0.; }
`;
const LOOP_L = `for(int i = 0; i < 10; i++){ if(i >= uTN) break; float am = uT[i].z; if(am <= .01) continue; vec2 q = tp(i); float ag = uT[i].w;`;

// Target Pulse: a new outline is born in the centre on every beat and grows until it is past every edge
const TARGET = (shape) => `
float tShape(vec2 d){ return ${shape}; }
vec3 pulses(vec2 p, vec2 o, float N, float w, float R, float spin){ vec3 c = vec3(0);
  for(int k = 0; k < 12; k++){ if(float(k) >= N) break; float age = (gPh() + float(k)) / N;
    vec2 d = (p - o) * rot(spin + (gN() - float(k)) * .2 * (uFlow - .5));
    float r = tShape(d) - age * R; c += pal(1. - age * .7) * beam(r, w * (1. + age)) * (k == 0 ? 1. + gKick(6.) : 1.); }
  return c; }
vec3 fx(vec2 uv){ vec2 p = asp(uv); float N = 2. + floor(uDensity * 10.); float R = length(vec2(A * .5, .5)) * 1.15;
  float spin = uFR * 2.; vec3 c = pulses(p, vec2(A * .5, .5), N, lw(), R, spin) * (1. - anyTouch() * .85);
  ${LOOP_L} c += pulses(p, q, N, lw(), R * 1.6, spin) * am; }      // fingers become the centre
  return c; }`;

// BlingBling: Repeat × Repeat grid, every shape zooms 1 → 0 over two bars; Celle-fase starts each cell on its own beat
// On the LED wall (picture 20:3) there are two sets instead: shapes that sit exactly in the 13 module columns, and big slanted ones that
// cross modules and gaps. Repeat steps: big one on the middle three + one per module · one per module · the same + slanted · 3 rows + slanted · 3 rows · 6 rows
const BLING = (shape, random, fit = '1.', square = 'false') => `
float modX(float i){ return i < 3.5 ? .025 + .1 * i : i < 8.5 ? .4 + .05 * (i - 4.) : .675 + .1 * (i - 9.); }   // a module's centre (as wallX in LPCommon.h)
float blS(vec2 d, float shp){ return ${shape}; }
float blL(float sd, float w){ return ss(w, w * .4, abs(sd)) * 1.2 + exp(-abs(sd) / (w * 4.)) * .2; }
float blT(vec2 c){ float b = 0.; ${LOOP_L} b = max(b, exp(-length(c - q) * 5.) * am); } return b; }
vec3 blOut(float s, float line, float b){ return pal(.3 + .7 * s + b * .3) * line * (.7 + .3 * kick(4.) + b * (1. + kick(3.))) * ss(0., .05, s); }
vec3 blWall(vec2 uv){ vec3 c = vec3(0); float lv = floor(uDensity * 5. + .5), st = floor(uFlow * 4. + .5), w0 = .015 + uSize * .12;
  float k = 0., e = 9.; for(int q = 0; q < 13; q++){ float t = abs(uv.x - modX(float(q))); if(t < e){ e = t; k = float(q); } }
  bool big = lv < .5 && abs(uv.x - .5) < .075; float m = lv < 2.5 ? 1. : lv < 4.5 ? 3. : 6., cols = m > 3.5 ? 2. : 1.;
  if(big || e < .025){                                                     // the shapes that fit: never turned, they stay full size for two beats and then shrink
    vec2 d, cc, id; float idx, tall = 1.;
    if(big){ d = vec2((uv.x - .5) * A, uv.y - .5) * 2.; cc = vec2(.5); idx = 6.; id = vec2(6., 0.); w0 *= .6; }
    else { float gx = ((uv.x - modX(k)) * 20. + .5) * cols, gy = uv.y * m; id = vec2(k * cols + floor(gx), floor(gy));
      cc = vec2(modX(k) + ((floor(gx) + .5) / cols - .5) / 20., (id.y + .5) / m); idx = m < 1.5 ? k : id.x + (m - 1. - id.y) * 13. * cols;
      if(m < 1.5) tall = 3.; d = vec2(fract(gx) - .5, (fract(gy) - .5) * tall) * 2.; }
    float b8 = (beats() - idx * st) / 8., lt = fract(b8), s = 1. - max(0., lt - .25) / .75, shp = floor(h21(id + floor(b8) * 7.3) * 4.);
    float top = min(.92, 1. - w0); bool box = tall > 1.5 && (${square});    // one square per module becomes a frame around the whole module
    float sd = box ? max(abs(d.x) - top * s, abs(d.y) - (2. + top) * s) : blS(d, shp) * ${fit} - s * top;
    c += blOut(s, blL(sd, w0), blT(asp(cc))); }
  if(lv > 1.5 && lv < 3.5) for(int j = 0; j < 4; j++){ float fj = float(j);   // the slanted ones: slow, a little dimmer, one after the other
    vec2 o = vec2((.15 + fj * .2333) * A, .5); float b16 = beats() / 16. + fj * .25, lt = fract(b16), s = 1. - lt, cy = floor(b16);
    float dir = mod(fj, 2.) < .5 ? 1. : -1., shp = floor(h21(vec2(fj, cy) * 3.7) * 4.);
    vec2 d = (asp(uv) - o) / .85 * rot(dir * (.35 + .5 * h21(vec2(cy, fj)) + T * .05));
    c += blOut(s, blL(blS(d, shp) - s, .012 + uSize * .035), blT(o)) * .6 * ss(0., .08, lt); }
  return c; }
vec3 fx(vec2 uv){ if(abs(A - 20. / 3.) < .05) return blWall(uv);
  float n = 1. + floor(uDensity * 5. + .5); float nx = max(1., floor(n * A + .5));   // Repeat = rows; columns fill the width so cells stay square
  vec2 g = uv * vec2(nx, n); vec2 gi = floor(g);
  float idx = gi.x + (n - 1. - gi.y) * nx;                                  // reading order: left→right, top→bottom
  float step_ = floor(uFlow * 4. + .5);                                    // 0 = all together, 1..4 = beats between cells
  float lt = fract((beats() - idx * step_) / 8.);
  float cyc = floor((beats() - idx * step_) / 8.);
  vec2 d = (fract(g) - .5) * 2. * vec2(A * n / nx, 1.);                    // square local space, no ovals
  float shp = floor(h21(gi + cyc * 7.3) * 4.);
  d *= rot(${random ? 'floor(h21(gi + cyc * 3.1) * 8.) * PI / 4. + ' : ''}(h11(idx) - .5) * T * .4);
  float s = 1. - lt;                                                       // the original zoom: size 1 → 0
  float w = .015 + uSize * .12; float sd = (${shape}) - s * .92;
  float boost = 0.; vec2 cc = (gi + .5) / vec2(nx, n); ${LOOP_L} boost = max(boost, exp(-length(asp(cc) - q) * 5.) * am); }
  float line = ss(w, w * .4, abs(sd)) * 1.2 + exp(-abs(sd) / (w * 4.)) * .2;
  return pal(.3 + .7 * s + boost * .3) * line * (.7 + .3 * kick(4.) + boost * (1. + kick(3.))) * ss(0., .05, s); }`;

// Odeology owl: the logo as 19 line segments (left half + centre, mirrored), drawn like a laser
const OWLD = `
const int OWLN = 19;
const vec4 OWL[19] = vec4[19](vec4(-0.1112,0.1992,0.0000,0.1992),vec4(-0.1112,0.1992,-0.1876,0.0747),vec4(-0.0946,0.1784,-0.0008,0.0954),vec4(-0.0008,0.0954,-0.0008,0.0041),vec4(-0.1817,0.0705,-0.0008,-0.0083),vec4(-0.1876,0.0747,-0.0008,-0.2448),vec4(0.0548,-0.1784,-0.1154,-0.4896),vec4(-0.2191,-0.0788,-0.0755,-0.1643),vec4(-0.0697,-0.1743,-0.2066,-0.3112),vec4(-0.3037,0.2780,-0.2996,0.0581),vec4(-0.5469,0.1245,-0.2996,0.0581),vec4(-0.2996,0.0581,-0.2191,-0.0788),vec4(-0.2191,-0.0788,-0.4349,-0.1328),vec4(-0.5012,0.4896,-0.1552,0.1436),vec4(-0.5012,0.4896,-0.5469,0.1245),vec4(-0.5469,0.1245,-0.4349,-0.1328),vec4(-0.4349,-0.1328,-0.2066,-0.3112),vec4(-0.2066,-0.3112,-0.1154,-0.4896),vec4(-0.1154,-0.4896,0.0000,-0.4896));
float owlD(vec2 p){ p.x = -abs(p.x); float d = 1e9; for(int k = 0; k < OWLN; k++) d = min(d, sdSeg(p, OWL[k].xy, OWL[k].zw)); return d; }
`;
const OWLH = LZ + OWLD + `
vec2 owlP(vec2 p, float s){ vec2 c = ctr(); return (p - c) / (s * (1. + anyTouch() * .3)); }     // owl space; fingers move it, holding makes it bigger
float owlS(){ return .35 + uDensity * .6; }
`;

// Grid bank for mapping lamps: crisp cells with black between, fading in and out on the beat.
// Faders: Size = Kolonner, Heat = Rækker (side by side), Density = Mængde (how many are lit), Flow = Fase (in order → random), Speed = Fade (pop → soft)
const GRID = (order, steps, random) => `
float beatsG(){ return uBeatCount + uBeat; }
vec3 fx(vec2 uv){ float nx = 1. + floor(uSize * 15. + .5); float ny = 1. + floor(uHeat * 15. + .5);
  vec2 g = uv * vec2(nx, ny); vec2 gi = floor(g); vec2 f = fract(g); float gy = ny - 1. - gi.y;   // gy counts rows from the top
  float S = max(1., ${steps});                                          // distinct steps in one cycle
  float spb = max(1., ceil(S / 8.)); float C = S / spb;                // steps per beat, cycle length in beats (≈ 2 bars at most)
  float cyc = floor(beatsG() / C);
  float o = fract(${order});                                            // 0..1 position in the sequence
  float r = h21(gi * 1.7 + ${random ? 'cyc * 7.3' : '0.'} + 3.1);
  o = mix(o, r, uFlow);                                                 // Fase: 0 = strict order, 1 = every cell on its own beat
  float start = floor(o * S + .5) / spb; float e_ = mod(beatsG() - start, C);
  float hm = pow(uDensity, 1.6); float dur = max(1. / spb, hm * (C - 1. / spb) + 1. / spb * (1. - hm));   // Mængde: one step lit … almost all
  float att = .02 + uSpeed * min(dur, 1.) * .5, rel = .02 + uSpeed * max(C - dur, .25) * .8;
  float env = ss(0., att, e_) * (1. - ss(dur, dur + rel, e_));
  vec2 cc = (gi + .5) / vec2(nx, ny);
  for(int i = 0; i < 10; i++){ if(i >= uTN) break; vec2 ti = floor(uT[i].xy * vec2(nx, ny)); if(ti == gi) env = max(env, uT[i].z); }   // touch a cell to light it
  return mix(uMid, uHigh, env) * env * 1.2; }                       // cells sit edge to edge, no black between`;

// Every finger gets its own owl right where it lands (nothing slides over); with no fingers one owl runs in the middle by itself.
// The effect only defines  vec3 look(vec2 p, vec2 o, float s, float k, float age)  – p screen point, o owl centre, s size, k seed, age = seconds since touch (-1 = auto)
const OWLM = (body) => OWLH + body + `
vec3 fx(vec2 uv){ vec2 p = asp(uv); float s = owlS(); vec3 c = vec3(0);
  float at = anyTouch(); if(at < .99) c += look(p, vec2(A * .5, .5), s, 0., -1.) * (1. - at);
  for(int i = 0; i < 10; i++){ if(i >= uTN) break; float am = uT[i].z; if(am <= .01) continue;
    c += look(p, tp(i), s * .7, float(i) + 1., uT[i].w) * am; }
  return c; }`;

// Dark techno: mostly black, palette-coloured light, hard on the kick
const DK = TK + `
vec3 ink(){ return pal(.85); }   /* same palette as everything else; Heat works as usual */
float fog(vec2 p){ return fbm(p * 2.5 + vec2(T * .05, -T * .03)); }
`;

// Two-shot: one look while you hold, another that fires when you let go
const TS = `
bool tsActive(int i){ return (uR[i].x < 0. && uT[i].z > .01) || (uR[i].x >= 0. && uR[i].x < 1.8); }
float polyD(vec2 p, float n){ float a = atan(p.x, p.y) + PI; float r = TAU / n; return cos(floor(.5 + a / r) * r - a) * length(p); }
`;

export const EFFECTS = [
  // ───────────── TOUCH ─────────────
  { id: 'glow', name: 'Glow', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float r = .04 + uSize * .45;
  ${LOOP(`float d = length(p - q); float g = exp(-d * d / (r * r)); c += pal(1. - d / (r * 2.)) * g * am * 1.4;`)}
  return c; }` },

  { id: 'rings', name: 'Rings', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0);
  float sp = 4. + uDensity * 30.; float w = .02 + uSize * .1;
  ${LOOP(`float d = length(p - q); float ph = fract(d * sp * .25 - T * .6);
    float ring = ss(w, 0., abs(ph - .5) * 2. * (1. / sp) * sp * .25);
    c += pal(fract(d * 2. - T * .1)) * ring * am * exp(-d * (2.5 - uSize * 2.));`)}
  return c; }` },

  { id: 'beams', name: 'Beams', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float w = .01 + uSize * .12;
  ${LOOP(`float d = abs(p.x - q.x); float b = exp(-d * d / (w * w)); float sh = .6 + .4 * sin(p.y * 20. * uDensity - T * 3.);
    c += pal(uv.y) * b * am * mix(1., sh, uFlow);`)}
  return c; }` },

  { id: 'horizon', name: 'Horizon', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float w = .01 + uSize * .12;
  ${LOOP(`float d = abs(p.y - q.y); float b = exp(-d * d / (w * w)); float sh = .6 + .4 * sin(p.x * 20. * uDensity + T * 3.);
    c += pal(uv.x / 1.) * b * am * mix(1., sh, uFlow);`)}
  return c; }` },

  { id: 'cross', name: 'Cross', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float w = .004 + uSize * .05;
  ${LOOP(`vec2 d = abs(p - q); float l = exp(-d.x / w) + exp(-d.y / w); c += mix(pal(.3), pal(1.), exp(-length(p - q) * 4.)) * l * am;`)}
  return c; }` },

  { id: 'spot', name: 'Spot', cat: 'touch', flash: true, src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float r = .04 + uSize * .4;
  ${LOOP(`float d = length(p - q); float s = ss(r, r * (.97 - uFlow * .5), d); c += mix(pal(1.), pal(.5), d / r) * s * am;`)}
  return c; }` },

  { id: 'lightning', name: 'Lightning', cat: 'touch', knobs: { flow: 'Hold' }, src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0);
  /* Hold: down = crawling, flickering bolts; up = each bolt strikes on the beat, freezes in its shape and fades (Speed = how often) */
  float slow = (uBeatCount + uBeat) * (uSpeed < .33 ? .5 : uSpeed < .66 ? 1. : 2.); float held = step(.5, uFlow);
  float t = held > .5 ? floor(slow) : floor(T * (6. + uSpeed * 20.));
  float env = held > .5 ? exp(-fract(slow) * (1.5 + (1. - uFlow) * 16.)) * (fract(slow) < .06 ? .6 + .6 * step(.5, h11(floor(uTime * 40.))) : 1.) * 1.4 : 1.;
  for(int i = 0; i < 10; i++){ if(i >= uTN) break; if(uT[i].z < .01) continue;
    vec2 a = tp(i); vec2 b = (i + 1 < uTN && uT[i+1].z > .01) ? tp(i + 1) : vec2(a.x + (h11(t + float(i)) - .5) * .6, 0.);
    vec2 ab = b - a; float L = length(ab); vec2 n = vec2(-ab.y, ab.x) / max(L, 1e-4);
    float h = clamp(dot(p - a, ab) / max(L * L, 1e-5), 0., 1.);
    float off = (fbm(vec2(h * 6. * (1. + uDensity * 3.), t)) - .5) * L * .5 * sin(h * PI);
    float d = abs(dot(p - a, n) - off); float w = .004 + uSize * .03;
    float core = w / (d + w); c += (pal(1. - h * .5) * core + pal(1.) * pow(core, 3.)) * uT[i].z * (h < 1. && h > 0. ? 1. : .15);
  } return c * 2.2 * env; }` },

  { id: 'chain', name: 'Chain', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float w = .003 + uSize * .03;
  for(int i = 0; i < 10; i++){ if(i >= uTN) break; if(uT[i].z < .01) continue;
    for(int j = 0; j < 10; j++){ if(j >= uTN) break; if(j <= i || uT[j].z < .01) continue;
      float d = sdSeg(p, tp(i), tp(j)); float pulse = .6 + .4 * sin(length(p - tp(i)) * 40. * uDensity - T * 6.);
      float core = w / (d + w); c += (pal(.4 + .6 * pulse) * core + pal(1.) * pow(core, 4.)) * min(uT[i].z, uT[j].z) * mix(1., pulse, uFlow); } }
  ${LOOP(`c += pal(1.) * exp(-length(p - q) * 40.) * am;`)}
  return c; }` },

  { id: 'polygon', name: 'Polygon', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec2 ce = tcenter(); float n = 0., mind = 1e3; float tot = 0.;
  for(int i = 0; i < 10; i++){ if(i >= uTN) break; if(uT[i].z < .01) continue; tot += 1.;
    for(int j = 0; j < 10; j++){ if(j >= uTN) break; if(j <= i || uT[j].z < .01) continue; mind = min(mind, sdSeg(p, tp(i), tp(j))); } }
  if(tot < 2.) { float d = length(p - ce); return pal(.6) * exp(-d * d / (.02 + uSize * .1)) * anyTouch(); }
  float d = length(p - ce); float R = 0.; for(int i = 0; i < 10; i++){ if(i >= uTN) break; if(uT[i].z < .01) continue; R = max(R, length(tp(i) - ce)); }
  float inside = ss(R, R * .6, d);
  float edge = exp(-mind * (60. - uSize * 50.));
  return (pal(d / max(R, .01)) * inside * (.5 + .5 * uFlow) + pal(1.) * edge) * anyTouch(); }` },

  { id: 'orbit', name: 'Orbit', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float N = floor(3. + uDensity * 13.); float R = .05 + uSize * .3;
  ${LOOP(`for(int k = 0; k < 16; k++){ if(float(k) >= N) break; float a = T * 1.5 + float(k) / N * TAU + float(i);
      vec2 o = q + vec2(cos(a), sin(a)) * R * (1. + .3 * sin(T * 2. + float(k)));
      c += pal(float(k) / N) * exp(-length(p - o) * (80. - uSize * 40.)) * am; }`)}
  return c * 1.5; }` },

  { id: 'starburst', name: 'Starburst', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float N = floor(4. + uDensity * 28.);
  ${LOOP(`vec2 d = p - q; float a = atan(d.y, d.x) + FT * 1.2; float r = length(d);
    float ray = pow(abs(cos(a * N * .5)), 20. - uSize * 18.); c += pal(1. - r) * ray * exp(-r * (5. - uSize * 4.)) * am + pal(1.) * exp(-r * 30.) * am;`)}
  return c; }` },

  { id: 'spiral', name: 'Spiral', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float arms = floor(1. + uDensity * 7.);
  ${LOOP(`vec2 d = p - q; float a = atan(d.y, d.x); float r = length(d);
    float s = sin(a * arms + log(r + .001) * (6. + uFlow * 10.) - T * 3.); float m = ss(.0, .6, s) * exp(-r * (6. - uSize * 5.));
    c += pal(fract(r * 2. - T * .2)) * m * am;`)}
  return c; }` },

  { id: 'tunnel', name: 'Tunnel', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv) - tcenter(); float r = length(p); float a = atan(p.y, p.x);
  float z = 1. / (r + .05); float rings = fract(z * (.2 + uDensity * .6) + T * .8);
  float segs = step(.5, fract(a / TAU * floor(4. + uDensity * 16.) + FT * .1));
  float m = ss(.0, .15, rings) * ss(.5, .3, rings);
  return pal(rings) * mix(m, m * segs, uFlow) * ss(0., .1 + uSize * .3, r) * (1.2 - r) * anyTouch(); }` },

  { id: 'magnet', name: 'Magnet', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); float pot = 0.;
  for(int i = 0; i < 10; i++){ if(i >= uTN) break; if(uT[i].z < .01) continue; float s = mod(float(i), 2.) < .5 ? 1. : -1.;
    vec2 d = p - tp(i); pot += s * atan(d.y, d.x) * uT[i].z; }
  float lines = abs(sin(pot * (2. + uDensity * 8.) + FT * 6.));
  float m = pow(1. - lines, 6. - uSize * 5.);
  vec3 n = nearest(p); return pal(1. - n.x) * m * anyTouch() * exp(-n.x * 1.5); }` },

  { id: 'smoke', name: 'Smoke', cat: 'touch', knobs: { density: 'Gravity', heat: 'Dark' }, src: `
vec3 palK(float t){ return pal(t - (uHeat - .5) * .7); }   /* Heat is Dark here, so keep the colours where they were */
float dk(float x){ float t = uHeat - .5; return t > 0. ? max(x - t * .8, 0.) / (1. - t * .8) : x * (1. - t * 1.6); }   /* Dark: up = only the thick parts stay, down = fuller */
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float g = ss(0., .6, uDensity);   // Gravity: down = smoke drifts out every way, up = rises
  ${LOOP(`vec2 d = p - q; float up = max(d.y, 0.); vec2 w = vec2(d.x + (fbm(vec2(d.y * 3., T * .5) + q * 7.) - .5) * up * 1.5, d.y);
    float col = exp(-w.x * w.x / (.002 + uSize * .02 + up * up * .2 * uFlow + up * .02));
    float n = dk(fbm(vec2(w.x * 6., d.y * 4. - T * 1.5) + float(i))); float m = col * n * ss(-.05, .05, d.y) * exp(-up * (2.5 - uSize * 1.5));
    float r = length(d), a = atan(d.y, d.x);                     // weightless: the same billows, pushed outward from the finger
    float nr = fbm(vec2(cos(a), sin(a)) * (1.5 + uFlow * 2.) + vec2(r * 4. - T * 1.2, float(i) * 3.)); float mr = dk(nr) * dk(nr) * ss(0., .04, r) * exp(-r * (5.5 - uSize * 3.5)) * 1.1;
    c += mix(palK(1. - r * 1.5) * mr, palK(1. - up * 1.5) * m, g) * am * 1.8;`)}
  return c; }` },

  { id: 'fire', name: 'Fire', cat: 'touch', knobs: { flow: 'Gravity' }, src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); float f = 0.; float g = ss(0., .6, uFlow);   // Gravity: down = flames burst out every way, up = rise
  ${LOOP(`vec2 d = p - q; float n = fbm(vec2(d.x * (5. + uDensity * 10.), d.y * 4. - T * 3.) + float(i) * 3.);
    float sh = 1. - length(vec2(d.x * (3. - uSize * 2.), max(d.y, 0.) * (1.6 - uSize) + min(d.y, 0.) * 6.)) * 2.4;
    float r = length(d), a = atan(d.y, d.x);
    float nr = fbm(vec2(cos(a), sin(a)) * (2. + uDensity * 5.) + vec2(r * 4. - T * 3., float(i) * 3.)); float shr = 1. - r * (1.6 - uSize) * 2.4;
    f += max(mix(shr + nr, sh + n, g) - .55, 0.) * am;`)}
  f = clamp(f * 1.6, 0., 1.5); return pal(f * .8) * f + pal(1.) * max(f - 1., 0.); }` },

  { id: 'aurora', name: 'Aurora', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0);
  ${LOOP(`float x = p.x - q.x; float wave = sin(x * (4. + uDensity * 6.) + T) * .08 + fbm(vec2(x * 2., T * .3)) * .15;
    float dy = p.y - (q.y + wave); float cur = exp(-max(dy, 0.) * (3. - uSize * 2.)) * ss(-.03, 0., dy);
    float rays = .5 + .5 * sin(x * 60. * (.3 + uDensity) + fbm(vec2(x * 4., T)) * 6.);
    c += pal(clamp(dy * 2., 0., 1.)) * cur * mix(1., rays, uFlow) * am * exp(-abs(x) * (3. - uSize * 2.));`)}
  return c; }` },

  { id: 'voronoi', name: 'Cells', cat: 'touch', knobs: { size: 'Cell size', density: 'Edge' }, src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv) * (3. + (1. - uSize) * 12.); /* Size = how big the cells are */ vec2 ip = floor(p), fp = fract(p); float d1 = 8., d2 = 8.; vec2 id;
  for(int y = -1; y <= 1; y++) for(int x = -1; x <= 1; x++){ vec2 g = vec2(x, y); vec2 o = h22(ip + g); o = .5 + .45 * sin(T + TAU * o);
    float d = length(g + o - fp); if(d < d1){ d2 = d1; d1 = d; id = ip + g; } else if(d < d2) d2 = d; }
  float edge = ss(.0, .05 + uDensity * .2, d2 - d1);                // Density = how wide the dark edge between cells is
  vec3 n = nearest(asp(uv)); float lit = exp(-n.x * (6. - uSize * 4.)) * n.y;
  return pal(h21(id)) * mix(1. - edge, edge, uFlow) * lit * 1.4; }` },

  { id: 'plasma', name: 'Touch plasma', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); float v = 0.; float k = 4. + uDensity * 16.;
  ${LOOP(`v += sin(length(p - q) * k - T * 2.) * am;`)}
  v += sin(p.x * k * .5 + T) * .5;
  vec3 n = nearest(p); return pal(.5 + .5 * sin(v)) * (.3 + .7 * ss(.0, 1., .5 + .5 * v)) * exp(-n.x * (3. - uSize * 2.5)) * anyTouch(); }` },

  { id: 'trail', name: 'Comet', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float r = .01 + uSize * .08;
  ${LOOP(`vec2 v = uV[i] * vec2(A, 1.); float sp = length(v); vec2 b = q - v * (.05 + uFlow * .4);
    float d = sdSeg(p, q, b); float h = clamp(dot(p - q, b - q) / max(dot(b - q, b - q), 1e-5), 0., 1.);
    c += pal(1. - h) * exp(-d * d / (r * r * (1. - h * .8))) * am * (1. - h * .5) * 1.4 + pal(1.) * exp(-length(p - q) / r * 1.5) * am * 1.5;`)}
  return c; }` },

  // ───────────── BEAT ─────────────
  { id: 'shock', name: 'Shockwave', cat: 'beat', knobs: { speed: 'Rate' }, steps: { speed: [[.2, '8 beats'], [.4, '4 beats'], [.7, '2 beats'], [1.01, '1 beat']] }, src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0);
  float P = uSpeed < .2 ? 8. : uSpeed < .4 ? 4. : uSpeed < .7 ? 2. : 1.;   /* Rate: a wave every 8, 4, 2 or 1 beat */
  float bt = uBeatCount + uBeat;
  ${LOOP(`float Q = P / 8.; float t0 = floor((bt - ag * uBpm / 60.) / Q + .5) * Q;   /* each finger keeps its own timing: snapped to the nearest 1/8 of the Rate (⅛ beat at 1 beat, ¼ at 2 …) */
    float ph = fract((bt - t0) / P); float R = ph * (.3 + uSize * 1.5);
    float d = length(p - q); float ring = exp(-abs(d - R) * (30. + uDensity * 60.)); c += pal(1. - ph) * ring * am * (1. - ph * .7);`)}
  return c * 1.3; }` },

  { id: 'kick', name: 'Kick', cat: 'beat', flash: true, knobs: { speed: 'Rate' }, steps: { speed: [[.2, '4 beats'], [.4, '2 beats'], [.6, '1 beat'], [.8, '½ beat'], [1.01, '¼ beat']] }, src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float bt = uBeatCount + uBeat;
  float P = uSpeed < .2 ? 4. : uSpeed < .4 ? 2. : uSpeed < .6 ? 1. : uSpeed < .8 ? .5 : .25;   /* Rate: a hit every 4 … ¼ beats */
  ${LOOP(`float Q = P / 8.; float t0 = floor((bt - ag * uBpm / 60.) / Q + .5) * Q;   /* each finger hits on its own grid, snapped near to when you touched */
    float k = exp(-fract((bt - t0) / P) * P * (3. + uFlow * 12.)) * uPulse; float d = length(p - q);
    c += pal(1. - d) * k * exp(-d * (5. - uSize * 4.5)) * am * 1.4;`)}
  return c; }` },

  { id: 'pulse', name: 'Pulse', cat: 'beat', src: `
vec3 fx(vec2 uv){ float k = kick(2. + uFlow * 14.); vec3 n = nearest(asp(uv)); float sp = mix(1., exp(-n.x * 3.), 1. - uSize);
  return mix(pal(.35), pal(1.), k) * (.35 + .65 * k) * sp * anyTouch(); }` },

  { id: 'chase', name: 'Chase', cat: 'beat', src: `
vec3 fx(vec2 uv){ float N = floor(2. + uDensity * 14.); float pos = fract(uBar) * N; float x = uv.x * N;
  float d = abs(fract(x - pos + .5) - .5); float b = ss(.1 + uSize * .5, 0., d);
  float tailx = fract((pos - x) / N); float tail = exp(-tailx * 30. * (1. - uFlow * .9));
  float vy = mix(1., nearY(uv.y, 3.) / max(anyTouch(), .001), uFlow * .7);
  return pal(floor(x) / N) * max(b, tail * .6) * vy * anyTouch(); }` },

  { id: 'bounce', name: 'Bounce', cat: 'beat', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float bt = uBeatCount + uBeat;
  ${LOOP(`float t0 = floor((bt - ag * uBpm / 60.) * 4. + .5) / 4.; float ph = fract(bt - t0);   /* each finger bounces in its own time, from the ¼ beat you touched on */
    vec2 b = vec2(q.x, q.y - .05 + (1. - abs(cos(ph * PI))) * (.1 + uSize * .5) - (.1 + uSize * .5) * .5);
    float d = length(p - b); c += pal(1. - d * 3.) * exp(-d * (25. - uDensity * 15.)) * am * 1.5;`)}
  return c; }` },

  { id: 'wipe', name: 'Wipe', cat: 'beat', src: `
vec3 fx(vec2 uv){ float ph = fract(uBar * (uDensity > .5 ? 2. : 1.)); vec2 c = tcenter() / vec2(A, 1.);
  float a = atan(uv.y - c.y, uv.x - c.x) + PI; float s = mod(a / TAU - ph, 1.);
  float m = mix(step(s, .5), ss(.5, 0., s), uFlow);
  return pal(s) * m * (.4 + uSize * .6) * anyTouch() * 1.4; }` },

  { id: 'steps', name: 'Steps', cat: 'beat', knobs: { density: 'Amount' }, src: `
vec3 fx(vec2 uv){ float N = 4. + floor(uDensity * 4.) * 4.; float st = floor(fract(uBar) * N); float col = floor(uv.x * N);
  float on = step(abs(col - st), .5) + step(h21(vec2(col, uBeatCount)), uFlow * .4);
  float f = fract(uv.x * N); float bar = ss(0., .04, f) * ss(1., .96, f);
  vec3 n = nearest(asp(uv)); float k = mix(1., .4 + .6 * kick(2.), uSize);
  return pal(col / N) * min(on, 1.) * bar * k * (.6 + .4 * exp(-n.x * 2.)) * anyTouch() * 1.3; }` },

  { id: 'strobe_hard', name: 'Strobe (hard)', cat: 'beat', flash: true, knobs: { speed: 'Frequency', size: 'High', density: 'Mid', off: ['heat', 'flow'] },
    steps: { speed: Array.from({ length: 25 }, (_, i) => [(i + .5) / 24, (i + 1) + ' Hz']) }, src: `
vec3 fx(vec2 uv){ float hz = 1. + floor(uSpeed * 24. + .5);         /* not limited: 1–25 Hz */
  float cyc = floor(uTime * hz);                                     /* alternates High / Mid; a colour turned down = black in its turn */
  vec3 col = mod(cyc, 2.) < 1. ? uHigh * uSize * 2. : uMid * uDensity * 2.;
  return col * anyTouch(); }` },

  { id: 'strobe', name: 'Strobe (safe)', cat: 'beat', flash: true, src: `
vec3 fx(vec2 uv){ float div = uDensity > .66 ? 4. : uDensity > .33 ? 2. : 1.; div = max(1., min(div, floor(600. / max(uBpm, 1.)))); /* never faster than 10 Hz */ float ph = fract(uBeat * div);
  float on = step(ph, .08 + uSize * .3); vec3 n = nearest(asp(uv));
  return mix(pal(1.), vec3(1.), uFlow) * on * mix(1., exp(-n.x * 4.), 1. - uSize) * anyTouch(); }` },

  { id: 'eq', name: 'EQ bars', cat: 'beat', src: `
vec3 fx(vec2 uv){ float N = floor(6. + uDensity * 26.); float col = floor(uv.x * N); vec2 c = tcenter();
  float base = .25 + .75 * h21(vec2(col, uBeatCount)); float near = nearX((col + .5) / N * A, 3. - uSize * 2.5) / max(anyTouch(), .001);
  float lvl = base * (.35 + .65 * kick(1.5 + uFlow * 4.)) * (.3 + .9 * near);
  float gap = step(.15, fract(uv.x * N)); float cell = step(.25, fract(uv.y * N * .6));
  return pal(uv.y / max(lvl, .01)) * step(uv.y, lvl) * gap * mix(1., cell, uFlow) * anyTouch() * 1.2; }` },

  { id: 'ping', name: 'Ping-pong', cat: 'beat', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); float bt = uBeatCount + uBeat;
  float r = .02 + uSize * .2; vec3 col = vec3(0);
  for(int i = 0; i < 10; i++){ if(i >= uTN) break; float am = uT[i].z; if(am < .01) continue; float y = uT[i].y;   // one ball per finger, on its own height
    float t0 = floor((bt - uT[i].w * uBpm / 60.) * 4. + .5) / 4.; float b = fract((bt - t0) / 8. + uT[i].x * .5) * 2.; float x = b < 1. ? b : 2. - b;   /* starts from where and when you touched */
    float d = length(p - vec2(x * A, y)); col += (pal(x) * exp(-d * d / (r * r)) + pal(.2) * exp(-abs(p.y - y) * 40.) * .3 * uFlow) * am; }
  return col * 1.5; }` },

  // ───────────── PIXEL ─────────────
  { id: 'sparkle', name: 'Sparkle', cat: 'pixel', src: `
vec3 fx(vec2 uv){ float N = 8. + uDensity * 56.; vec2 g = floor(asp(uv) * N); float r = h21(g + floor(T * (2. + uSpeed * 10.) + h21(g) * 7.));
  float tw = step(.92 - uSize * .4, r) * fract(T * 3. + h21(g) * 9.);
  vec3 n = nearest(asp(uv)); float near = mix(1., exp(-n.x * 4.), uFlow);
  return pal(h21(g + 3.)) * (1. - tw) * step(.001, tw) * near * anyTouch() * 1.5; }` },

  { id: 'rain', name: 'Rain', cat: 'pixel', knobs: { density: 'Amount' }, src: `
vec3 fx(vec2 uv){ float N = 8. + uDensity * 48. + pow(uDensity, 3.) * 110.; float col = floor(uv.x * N); float sp = .3 + h11(col) * .8;   // up to ~165 columns
  float y = fract(uv.y + T * sp * .5 + h11(col * 3.1)); float len = .1 + uSize * .6;
  float drop = ss(len, 0., y) * step(0., y); float head = ss(.03, .0, y);
  float near = mix(1., nearX(asp(uv).x, 7.) / max(anyTouch(), .001), uFlow);   // Flow: rain only around each finger
  return (pal(1. - y / len) * drop + pal(1.) * head) * step(.15, fract(uv.x * N)) * near * anyTouch(); }` },

  { id: 'blocks', name: 'Blocks', cat: 'pixel', src: `
vec3 fx(vec2 uv){ float N = 2. + floor(uDensity * 14.); vec2 g = floor(vec2(uv.x * N * A / max(A, 1.) * (A > 1. ? A : 1.), uv.y * N));
  float t = floor(T * 3.5) + floor(uBeatCount * uFlow);
  float on = step(.55 - uSize * .4, h21(g + t * 7.31)); vec3 n = nearest(asp(uv));
  return pal(h21(g + t)) * on * (.4 + .6 * exp(-n.x * 2.)) * anyTouch(); }` },

  { id: 'checker', name: 'Checker', cat: 'pixel', src: `
vec3 fx(vec2 uv){ float N = 2. + floor(uDensity * 14.); vec2 g = floor(asp(uv) * N); float s = mod(g.x + g.y + uBeatCount, 2.);
  vec3 n = nearest(asp(uv)); float m = mix(s, 1. - s, step(.5, fract(uBar * 2.)) * uFlow);
  return mix(pal(.0), pal(1.), m) * mix(1., exp(-n.x * 3.), 1. - uSize) * anyTouch(); }` },

  { id: 'scanner', name: 'Scanner', cat: 'pixel', src: `
vec3 fx(vec2 uv){ float N = 1. + floor(uDensity * 6.); float w = .01 + uSize * .1; vec3 c = vec3(0);
  for(int k = 0; k < 7; k++){ if(float(k) >= N) break; float ph = fract(T * .25 + float(k) / N); float y = abs(ph * 2. - 1.);
    float x = mix(uv.y, uv.x, step(.5, mod(float(k), 2.)) * step(.5, uFlow)); float d = abs(x - y);
    c += pal(.3 + .7 * float(k) / N) * (exp(-d / w) + exp(-d / (w * 5.)) * .15); }
  vec3 n = nearest(asp(uv)); return c * (.5 + .5 * exp(-n.x * 2.)) * anyTouch(); }` },

  { id: 'noisegrid', name: 'Noise grid', cat: 'pixel', src: `
vec3 fx(vec2 uv){ float N = 4. + uDensity * 40.; vec2 g = (floor(asp(uv) * N) + .5) / N; float v = fbm(g * (2. + uSize * 4.) + vec2(T * .3, -T * .2));
  v = mix(v, step(.5, v), uFlow); vec3 n = nearest(asp(uv));
  return pal(v) * ss(.3, .8, v) * (.5 + .5 * exp(-n.x * 3.)) * anyTouch() * 1.4; }` },

  { id: 'stars', name: 'Starfield', cat: 'pixel', knobs: { speed: 'Speed' }, steps: { speed: [[.47, 'Backward'], [.53, 'Stop'], [1.01, 'Forward']] }, src: `
vec3 fx(vec2 uv){ vec2 c = tcenter(); vec2 p = asp(uv) - c; vec3 col = vec3(0);
  /* Speed: middle = standing still, up = flying forward, down = backward (top speed a bit calmer than before) */
  for(int l = 0; l < 4; l++){ float z = fract(float(l) * .25 + uSP * .2); float sc = mix(20., .5, z) * (.5 + uDensity);
    vec2 q = p * sc; vec2 g = floor(q); vec2 o = h22(g + float(l) * 13.); float d = length(fract(q) - o);
    float sz = (.02 + uSize * .1) * z * 2.; col += pal(h21(g)) * ss(sz, 0., d) * ss(0., .2, z) * step(.7, h21(g + 5.)); }
  return col * anyTouch() * 2.; }` },

  { id: 'pixels', name: 'Pixel walk', cat: 'pixel', src: `
vec3 fx(vec2 uv){ float N = 6. + floor(uDensity * 26.); vec2 g = floor(asp(uv) * N); vec3 c = vec3(0);
  ${LOOP(`vec2 tg = floor(q * N); float d = abs(g.x - tg.x) + abs(g.y - tg.y); float ring = fract(T * .6 + float(i) * .3) * (4. + uSize * 12.);
    c += pal(1. - d / 12.) * (step(abs(d - ring), .5) * .9 + step(d, .5)) * am;`)}
  vec2 f = fract(asp(uv) * N); return c * step(.1, f.x) * step(.1, f.y); }` },

  // ───────────── WASH ─────────────
  { id: 'gradient', name: 'Gradient', cat: 'wash', src: `
vec3 fx(vec2 uv){ vec2 c = tcenter(); vec2 p = asp(uv) - c; float a = FT * .4 + (c.x / A) * PI;
  float g = dot(p, vec2(cos(a), sin(a))) * (1. + uDensity * 3.) + .5; g = mix(fract(g), .5 + .5 * sin(g * PI), .5);
  return pal(g) * (.6 + uSize * .6) * anyTouch(); }` },

  { id: 'waves', name: 'Waves', cat: 'wash', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); vec2 ce = tcenter(); float N = 2. + floor(uDensity * 6.);
  for(int k = 0; k < 8; k++){ if(float(k) >= N) break; float fk = float(k);
    float y = ce.y + sin(p.x * (2. + fk) + T * (1. + fk * .3)) * (.05 + uSize * .3) * (1. - fk / N * .5);
    c += pal(fk / N) * exp(-abs(p.y - y) * (40. - uFlow * 35.)); }
  return c * anyTouch(); }` },

  { id: 'liquid', name: 'Liquid', cat: 'wash', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv) * (1. + uDensity * 3.);   /* the liquid stays put in space (it used to slide with the fingers' centre, which jumped when a loop restarted or a point wrapped) – your fingers light it up */
  vec2 q = vec2(fbm(p + T * .1), fbm(p + 5.2 - T * .1)); vec2 r = vec2(fbm(p + 4. * q + 1.7 + T * .15), fbm(p + 4. * q + 9.2));
  float v = fbm(p + (2. + uFlow * 4.) * r); vec3 n = nearest(asp(uv));
  return pal(v * 1.3) * ss(.2, .9, v) * mix(1., exp(-n.x * 2.), 1. - uSize) * anyTouch() * 1.5; }` },

  { id: 'kplasma', name: 'Kaleido plasma', cat: 'wash', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv) - tcenter(); float N = 3. + floor(uDensity * 9.); float a = atan(p.y, p.x); float r = length(p);
  a = mod(a, TAU / N); a = abs(a - PI / N); p = vec2(cos(a), sin(a)) * r * (2. + uSize * 6.);
  float v = sin(p.x * 3. + T) + sin(p.y * 4. - T * 1.3) + sin(length(p) * 3. - T * .7);
  return pal(.5 + .5 * sin(v * (1. + uFlow * 2.))) * ss(-.5, 1.5, v) * anyTouch(); }` },

  { id: 'clouds', name: 'Clouds', cat: 'wash', knobs: { heat: 'Dark' }, src: `
vec3 palK(float t){ return pal(t - (uHeat - .5) * .7); }   /* Heat is Dark here, so keep the colours where they were */
float dk(float x){ float t = uHeat - .5; return t > 0. ? max(x - t * .8, 0.) / (1. - t * .8) : x * (1. - t * 1.6); }   /* Dark: up = only the thick parts stay, down = fuller */
vec3 fx(vec2 uv){ vec2 p = asp(uv) * (1. + uDensity * 4.); float v = fbm(p + vec2(T * .2, 0.) + fbm(p * 2. - T * .1) * uFlow * 2.);
  vec3 n = nearest(asp(uv)); float light = exp(-n.x * (3. - uSize * 2.5)) * n.y; float t = uHeat - .5;
  float lo = .3 + t * .5, hi = .7 + max(t, 0.) * .2;                          /* Dark: up = more sky between the clouds, down = fuller */
  return palK(v + light * .3) * ss(lo, hi, v) * light * 1.6; }` },

  { id: 'prism', name: 'Prism', cat: 'wash', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv) - tcenter(); p *= rot(FT * .2); float N = 2. + floor(uDensity * 10.);
  float b = fract(p.x * N * .5 + p.y * .3); float tri = abs(b * 2. - 1.); float m = ss(.4 - uSize * .3, .5, tri);
  return pal(fract(p.x * .5 + .5)) * m * exp(-length(p) * .8) * anyTouch() * 1.3; }` },

  { id: 'solid', name: 'Solid', cat: 'wash', flash: true, src: `
vec3 fx(vec2 uv){ vec3 n = nearest(asp(uv)); float h = uFlow; return pal(mix(uSize, 1. - n.x * .5, h)) * anyTouch(); }` },

  { id: 'split', name: 'Split', cat: 'wash', src: `
vec3 fx(vec2 uv){ vec2 c = tcenter() / vec2(A, 1.); float s = .005 + uSize * .1;
  float l = ss(c.x - s, c.x + s, uv.x); float u = ss(c.y - s, c.y + s, uv.y);
  vec3 a = mix(pal(0.), pal(.5), l), b = mix(pal(.5), pal(1.), l);
  return mix(mix(a, b, u), pal(.5 + .5 * sin(T)), uFlow * .3) * anyTouch(); }` },
// ───────────── more (v0.2) ─────────────
  { id: 'ripple', name: 'Ripple', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); float h = 0.;
  ${LOOP(`float d = length(p - q); float r = ag * (.15 + uSpeed * .5); float w = d - r;
    h += sin(w * (40. + uDensity * 80.)) * exp(-w * w * 60.) * exp(-ag * (.6 - uSize * .4)) * am;
    h += .4 * sin(d * (30. + uDensity * 60.) - T * 6.) * exp(-d * (8. - uSize * 6.)) * am;`)}
  float v = clamp(h * .5 + .5, 0., 1.); return pal(v) * ss(.45, 1., v) * 1.8; }` },

  { id: 'laser', name: 'Lasers', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float N = 1. + floor(uDensity * 5.); float w = .0015 + uSize * .01;
  ${LOOP(`for(int k = 0; k < 6; k++){ if(float(k) >= N) break; float fk = (float(k) + .5) / N;
      vec2 src = vec2(fk * A, 0.) + vec2(sin(T * .7 + float(k)) * .05 * uFlow, 0.);
      vec2 dir = normalize(q - src); vec2 ext = src + dir * 3.; float d = sdSeg(p, src, ext);
      c += pal(.6 + .4 * fk) * (w / (d + w)) * .35 * am * ss(-.1, .2, dot(p - src, dir)); }`)}
  return c; }` },

  { id: 'fan', name: 'Beam fan', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float N = 2. + floor(uDensity * 10.); vec2 src = vec2(A * .5, -.05);
  vec2 pd = p - src; float a = atan(pd.y, pd.x); float fall = exp(-length(pd) * .6);
  ${LOOP(`vec2 qd = q - src; float a0 = atan(qd.y, qd.x); float spread = .1 + uSize * .9;
    for(int k = 0; k < 12; k++){ if(float(k) >= N) break; float off = (float(k) / max(N - 1., 1.) - .5) * spread + sin(T + float(k)) * .05 * uFlow;
      float d = abs(a - a0 - off); float w = .01 + uSize * .02; c += pal(.4 + .6 * float(k) / N) * (1. - ss(0., w, d)) * am * fall; }`)}
  return c; }` },

  { id: 'halo', name: 'Halo', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float R = .05 + uSize * .3;
  ${LOOP(`float d = length(p - q); float r = R * (1. + .15 * sin(T * 3. + float(i)) * uFlow + .2 * kick(4.) * uDensity);
    c += pal(.7) * exp(-abs(d - r) * 60.) * am + pal(.3) * exp(-abs(d - r) * 12.) * am * .4;`)}
  return c * 1.3; }` },

  { id: 'warpgrid', name: 'Warp grid', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec2 w = p;
  ${LOOP(`vec2 d = p - q; float L = length(d); w += d / (L * L * (20. - uSize * 15.) + .3) * am * (.1 + uFlow * .3) * -1.;`)}
  float N = 6. + uDensity * 30.; vec2 g = abs(fract(w * N) - .5); float line = ss(.06, .0, min(g.x, g.y) / N * 10.);
  vec3 n = nearest(p); return pal(1. - n.x) * line * exp(-n.x * 1.5) * anyTouch() * 1.4; }` },

  { id: 'halftone', name: 'Halftone', cat: 'pixel', src: `
vec3 fx(vec2 uv){ float N = 10. + uDensity * 50.; vec2 p = asp(uv) * N; vec2 c = floor(p) + .5; vec2 cp = c / N;
  vec3 n = nearest(cp); float v = exp(-n.x * (3. - uSize * 2.5)) * n.y; v *= .7 + .3 * sin(T * 2. + c.x * .3 + c.y * .2) * uFlow + .3 * (1. - uFlow);
  float r = length(p - c); return pal(.3 + v * .7) * ss(v * .7, v * .7 - .08, r) * 2.; }` },

  { id: 'sweep', name: 'Radar sweep', cat: 'beat', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv) - tcenter(); float a = atan(p.y, p.x) / TAU + .5; float ph = fract(uBar * (uDensity > .5 ? 2. : 1.));
  float d = fract(ph - a); float beam = exp(-d * (8. + (1. - uFlow) * 30.)); float r = length(p);
  return pal(1. - d) * beam * ss(.1 + uSize * 1.4, 0., r) * anyTouch() * 1.5; }` },

  { id: 'quad', name: 'Quad flash', cat: 'beat', src: `
vec3 fx(vec2 uv){ float N = uDensity > .5 ? 3. : 2.; vec2 g = floor(uv * N); float id = g.y * N + g.x; float cells = N * N;
  float cur = mod(uBeatCount, cells); float seq = mix(cur, floor(h11(uBeatCount * 1.7) * cells), uFlow);
  float on = step(abs(id - seq), .5) * kick(1. + uSize * 6.);
  vec2 f = fract(uv * N); float edge = ss(0., .02, f.x) * ss(0., .02, f.y);
  return pal(id / cells) * on * edge * anyTouch() * 1.3; }` },

  { id: 'breathe', name: 'Breathe', cat: 'beat', knobs: { size: 'Size', flow: 'Strength', density: 'Rate' }, src: `
vec3 fx(vec2 uv){ float ph = .5 - .5 * cos(uBar * TAU * (uDensity > .5 ? 2. : 1.)); vec3 n = nearest(asp(uv));
  float sp = exp(-n.x * mix(14., .3, uSize));                        /* Size: small glow around the fingers … the whole picture */
  float lvl = mix(1., .25 + .75 * ph, uFlow);                          /* Strength: how deep it breathes */
  return mix(pal(.1), pal(.9), ph) * lvl * sp * anyTouch(); }` },

  { id: 'glitch', name: 'Glitch', cat: 'pixel', src: `
vec3 fx(vec2 uv){ float N = 8. + uDensity * 60.; float row = floor(uv.y * N); float t = floor(T * (4. + uSpeed * 12.)) + uBeatCount;
  float sh = (h21(vec2(row, t)) - .5) * step(.7 - uFlow * .5, h21(vec2(row, t + 3.))) * .3;
  vec2 q = vec2(uv.x + sh, uv.y); vec3 n = nearest(asp(q)); float b = exp(-n.x * (5. - uSize * 4.)) * n.y;
  float split = .01 + uFlow * .03; vec3 n2 = nearest(asp(q + vec2(split, 0)));
  return vec3(pal(.9).r * b, pal(.6).g * exp(-n2.x * (5. - uSize * 4.)) * n2.y, pal(.3).b * b) * 1.6 + pal(1.) * step(.985, h21(vec2(row, t * 1.3))) * .5 * anyTouch(); }` },

  { id: 'mosaic', name: 'Mosaic', cat: 'pixel', src: `
vec3 fx(vec2 uv){ float N = 4. + uDensity * 30.; vec2 g = (floor(asp(uv) * N) + .5) / N; vec2 c = tcenter();
  float v = fbm(g * 2. + (g - c) * sin(T * .5) * uFlow + T * .15); v = floor(v * 5.) / 5.;
  vec3 n = nearest(g); return pal(v + .2) * (.4 + .6 * exp(-n.x * (2.5 - uSize * 2.))) * anyTouch() * 1.2 * step(.08, fract(asp(uv).x * N)) * step(.08, fract(uv.y * N)); }` },

  { id: 'caustics', name: 'Caustics', cat: 'wash', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv) * (3. + uDensity * 8.) + tcenter(); float t = (T * .4 + F1 * .6);
  vec2 w = p + vec2(fbm(p * .5 + t * .2), fbm(p * .5 - t * .2 + 4.)) * 2.;
  float v = abs(sin(w.x + t) + sin(w.y * 1.3 - t * .7) + sin((w.x + w.y) * .7 + t * .5)) / 3.;
  v = pow(1. - v, 6. - uSize * 4.); vec3 n = nearest(asp(uv));
  return pal(v) * v * 1.6 * (.35 + .65 * exp(-n.x * 2.)) * anyTouch(); }` },

  { id: 'moire', name: 'Moiré', cat: 'wash', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); float k = 30. + uDensity * 120.; float v = 0.; float cnt = 0.;
  ${LOOP(`v += sin(length(p - q) * k - F1 * 2.); cnt += 1.;`)}
  if(cnt < 2.) v += sin(length(p - tcenter() - vec2(.05 + uSize * .2, 0.)) * k);
  v = ss(.2, 1., v * .5 + .5); vec3 n = nearest(p); return pal(v) * v * exp(-n.x * (1.5 - uSize)) * anyTouch(); }` },

  { id: 'radial', name: 'Sunrise', cat: 'wash', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec2 c = tcenter(); float d = length(p - c); float r = .2 + uSize * 1.2;
  float rays = .5 + .5 * sin(atan(p.y - c.y, p.x - c.x) * floor(6. + uDensity * 24.) + FT * 3.);
  float v = ss(r, 0., d); return pal(v) * (v * .9 + rays * v * .4 * uFlow + .05) * anyTouch(); }` },
// ───────────── media ─────────────
  { id: 'video_raw', name: 'Video (as is)', cat: 'media', media: true, selfrun: true, def: { trails: 0 }, knobs: { size: 'Frame' }, steps: { size: [[.5, 'Fit'], [1.01, 'Fill']] }, src: `
uniform sampler2D uMedia; uniform vec2 uMediaSize; uniform float uHasMedia;
vec3 fx(vec2 uv){
  if(uHasMedia < .5){ vec2 g = abs(fract(asp(uv) * 6.) - .5); return vec3(.12) * step(.47, max(g.x, g.y)); }
  /* the picture exactly as it is: no touches, palette or effects – Fit shows all of it, Fill covers the frame */
  float ma = uMediaSize.x / uMediaSize.y; vec2 p = uv - .5;
  if(uSize < .5){ if(A > ma) p.x *= A / ma; else p.y *= ma / A; } else { if(A > ma) p.y *= ma / A; else p.x *= A / ma; }
  vec2 t = p + .5; if(t.x < 0. || t.x > 1. || t.y < 0. || t.y > 1.) return vec3(0.);
  return texture(uMedia, t).rgb; }` },
  { id: 'media', name: 'Image / video', cat: 'media', media: true, src: `
uniform sampler2D uMedia; uniform vec2 uMediaSize; uniform float uHasMedia;
vec3 fx(vec2 uv){
  if(uHasMedia < .5){ vec2 g = abs(fract(asp(uv) * 6.) - .5); return pal(.5) * .25 * step(.47, max(g.x, g.y)) * anyTouch(); }
  float ma = uMediaSize.x / uMediaSize.y; vec2 c = tcenter() / vec2(A, 1.);
  // fit the media inside the frame, zoom with Size, tile with Density, pan with the touches
  vec2 p = (uv - .5) * vec2(A / ma, 1.); p *= 1.6 - uSize * 1.3; p *= 1. + floor(max(uDensity - .5, 0.) * 8.);
  p += (c - .5) * .5 * uFlow; vec2 t = p + .5;
  vec3 m = texture(uMedia, t).rgb; float l = dot(m, vec3(.2126, .7152, .0722));
  vec3 col = mix(m, pal(l), clamp(uHeat * 2. - .2, 0., 1.));   // Heat: original colours → palette colours
  vec3 n = nearest(asp(uv)); float spot = mix(1., exp(-n.x * 2.5), uFlow * .8);
  return col * spot * anyTouch(); }` },
  { id: 'mediaspot', name: 'Image spot', cat: 'media', media: true, src: `
uniform sampler2D uMedia; uniform vec2 uMediaSize; uniform float uHasMedia;
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float r = .05 + uSize * .4; float ma = uMediaSize.x / max(uMediaSize.y, 1.);
  ${LOOP(`vec2 d = (p - q) / r; float m = ss(1., .85 - uFlow * .5, length(d));
    vec3 img = uHasMedia > .5 ? texture(uMedia, d * vec2(1., ma) * .5 * (1. + uDensity) + .5).rgb : pal(.7);
    c += mix(img, pal(dot(img, vec3(.33))), clamp(uHeat * 2. - .2, 0., 1.)) * m * am;`)}
  return c; }` },
{ id: 'text', name: 'Text', cat: 'media', textfx: true, src: `
uniform sampler2D uText; uniform float uTextAspect;
vec3 fx(vec2 uv){
  // scrolling text band(s); Size = text height, Density = number of lines, Flow = wave, touches light it up
  float lines = 1. + floor(uDensity * 4.); float hgt = (.15 + uSize * .7) / lines;
  vec2 p = asp(uv); float row = floor(uv.y * lines); float ly = fract(uv.y * lines);
  float yy = (ly - .5) / (hgt * lines) + .5;
  float dir = mod(row, 2.) < .5 ? 1. : -1.;
  float xx = p.x / (hgt * lines * uTextAspect) + dir * T * .15 + row * .37;
  yy += sin(xx * 6.283 + T * 2.) * .15 * uFlow;
  float m = (yy > 0. && yy < 1.) ? texture(uText, vec2(fract(xx), yy)).r : 0.;
  vec3 n = nearest(p); float lit = mix(1., exp(-n.x * 2.), .5);
  return pal(.35 + .65 * m * lit + uv.x * .15) * m * lit * anyTouch() * 1.2; }` },
// ───────────── shape ripples (rings of shapes, one born on every beat) ─────────────
  { id: 'sqripple', knobs: { size: 'Spacing', flow: 'Turn', speed: 'Growth', density: 'Count' }, name: 'Square ripple', cat: 'beat', src: SHAPE_RIPPLE(`return max(abs(p.x), abs(p.y));`) },
  { id: 'triripple', knobs: { size: 'Spacing', flow: 'Turn', speed: 'Growth', density: 'Count' }, name: 'Triangle ripple', cat: 'beat', src: SHAPE_RIPPLE(`return polyR(p, 3.);`) },
  { id: 'hexripple', knobs: { size: 'Spacing', flow: 'Turn', speed: 'Growth', density: 'Count' }, name: 'Hexagon ripple', cat: 'beat', src: SHAPE_RIPPLE(`return polyR(p, 6.);`) },
  { id: 'diaripple', knobs: { size: 'Spacing', flow: 'Turn', speed: 'Growth', density: 'Count' }, name: 'Diamond ripple', cat: 'beat', src: SHAPE_RIPPLE(`return abs(p.x) + abs(p.y);`) },
  { id: 'starripple', knobs: { size: 'Spacing', flow: 'Turn', speed: 'Growth', density: 'Count' }, name: 'Star ripple', cat: 'beat', src: SHAPE_RIPPLE(`return starR(p);`) },
  { id: 'mixripple', knobs: { size: 'Spacing', flow: 'Turn', speed: 'Growth', density: 'Count' }, name: 'Shape mix', cat: 'beat', src: SHAPE_RIPPLE(`float s = mod(k, 4.); return s < 1. ? max(abs(p.x), abs(p.y)) : s < 2. ? polyR(p, 3.) : s < 3. ? length(p) : polyR(p, 6.);`) },
// ───────────── EVENT: New Year countdown (clock comes from the app: uCdLeft = seconds to midnight, negative after) ─────────────
  { id: 'newyear', name: 'New Year countdown', cat: 'event', selfrun: true, cdfx: true, ownTrails: true, def: { trails: .55, speed: 0, flow: .5 },
    knobs: { size: 'Text size', heat: 'Gold → palette', trails: 'Firework trails', flow: 'Text ↕', speed: 'Owl logo', density: 'Fireworks' }, src: OWLD + `
uniform sampler2D uCdTex; uniform float uCdAspect, uCdLeft, uCdFade, uCdLines;
uniform int uNU;   // always 0 – added to loop limits so the Windows (Direct3D) shader compiler keeps them as real loops instead of unrolling everything (that took minutes)
uniform float uOwlStyle, uCdTouch, uCdX;   // uCdX = text left/right (New Year sheet)   // uCdTouch 0 = fingers do nothing on this layer
uniform float uFwTrail;   // the Trails fader, used here for the fireworks only (the text never smears)
vec3 gold(float t){ t = clamp(t, 0., 1.); return mix(mix(vec3(.42, .2, .04), vec3(.95, .62, .22), ss(0., .6, t)), vec3(1., .9, .66), ss(.55, 1., t)); }   // deep amber → gold → champagne
// Heat: middle and down = pure gold, up = the palette's colours take over
vec3 tint(vec3 g, float k){ return mix(g, pal(k) * (.55 + .6 * dot(g, vec3(.333))), clamp((uHeat - .5) * 2., 0., 1.)); }
float textH(){ return min(min((uSize < .5 ? mix(.05, .61, uSize * 2.) : .3 + uSize * .62) *   /* the bottom half of Size now goes much smaller */ (1. + .62 * (uCdLines - 1.)), .98), A * .94 / max(uCdAspect, .1)); }   // never wider or taller than the frame; stacked lines get a taller block
// the clock text: x = sharp letters, y = soft glow (baked into the texture's green channel)
float detent(float v){ return v < .45 ? v / .45 * .5 : v > .55 ? .5 + (v - .55) / .45 * .5 : .5; }   // the middle 10 % of the travel all means "centred" – easy to find by hand
vec2 cdC(){ return vec2(A * (.5 + (detent(uCdX) - .5) * .9), .5 + (detent(uFlow) - .5) * .9); }   // where the text sits: the sheet's slider = left/right, the Text ↕ fader = up/down
vec2 cdText(vec2 p, float scale){ float h = textH() * scale; vec2 cc = cdC();
  vec2 q = vec2((p.x - cc.x) / (h * uCdAspect) + .5, (p.y - cc.y) / h + .5);
  if(q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1.) return vec2(0);
  return texture(uCdTex, q).rg; }
// gold fill: dark at the bottom, light at the top, with a soft highlight sweeping across
vec3 goldFill(vec2 p, float speed){ vec2 cc = cdC(); float ny = clamp((p.y - cc.y) / textH() + .5, 0., 1.); ny = fract(min(ny, .999) * uCdLines);   // dark → light on every line
  float sweep = (p.x - cc.x) * .22 + (p.y - cc.y + .5) * .6 - (fract(uTime * speed) * 4. - 2.);
  return tint(gold(.3 + .7 * ny), .85) + vec3(1., .95, .85) * exp(-sweep * sweep * 30.) * .55; }
// twinkling gold dust
float glitter(vec2 p, float amt){ vec2 g = p * 46.; vec2 id = floor(g); float h = h21(id); if(h > amt) return 0.;
  vec2 o = h22(id) - .5; float d = length(fract(g) - .5 - o * .6);
  return exp(-d / .045) * pow(.5 + .5 * sin(uTime * (1.5 + h * 4.) + h * 60.), 6.); }
// ── fireworks ──
float reachAt(float t, float R){ return R * (1. - exp(-3.2 * max(t, 0.))); }   // fast out, then slowing down
vec2 gravAt(float t){ return vec2(0., -.09 * t * t); }                        // gravity pulls the whole shell down
float trailT(){ return .06 + uFwTrail * .7 + uFwTrail * uFwTrail * 1.9; }   // top of the fader = very long streaks (≈2.7 s of path)                                 // how many seconds of path each spark drags behind it
float spark(vec2 p, float k){ return .55 + .45 * step(.4, h21(floor(p * max(260., uRes.y * .5)) + floor(uTime * 26.) + k)); }   // trails crackle a little
// the rocket going up – it arrives at c when t = 0
vec3 rocket(vec2 p, vec2 c, float t, float s){
  if(t < -.75 || t >= 0. || p.y > c.y + .08) return vec3(0);
  float sway = (h11(c.x * 7.7) - .5) * .14, tr = (.1 + uFwTrail * .6) / .75;
  vec2 P0; float o = 0.;
  for(int i = 0; i <= 4 + uNU; i++){ float u = (t + .75) / .75 - tr * float(i) / 4.; if(u < 0.) break;
    float e = 1. - (1. - u) * (1. - u); vec2 P = vec2(c.x + (1. - u) * sway, mix(-.08, c.y, e));
    if(i == 0) o += exp(-length(p - P) / .006) * 2.2; else o += exp(-sdSeg(p, P0, P) / .0045) * (1. - float(i) / 5.) * .9 * spark(p, s);
    P0 = P; }
  return vec3(1., .82, .55) * o; }
// a classic shell: sparks fly out, each dragging its own (gravity-bent) trail
vec3 shell(vec2 p, vec2 c, float t, float s, float R){
  vec2 d = p - c; float tau = trailT();
  if(length(d - gravAt(t) * .5) > R * 1.3 + .12 + .05 * t * t) return vec3(0);
  float N = 26. + floor(h11(s * 7.1) * 14.);
  // which spokes can reach this pixel: gravity bends the streaks, so look from the burst point, from where the sparks are now, and halfway
  float ka = floor(atan(d.y, d.x) / TAU * N + .5); vec2 g = gravAt(t);
  float kb = floor(atan(d.y - g.y, d.x) / TAU * N + .5), kc = floor(atan(d.y - g.y * .5, d.x) / TAU * N + .5);
  kb -= N * floor((kb - ka) / N + .5); kc -= N * floor((kc - ka) / N + .5);
  float klo = min(ka, min(kb, kc)) - 1., khi = max(ka, max(kb, kc)) + 1.;
  if(khi - klo > N * .35){ klo = 0.; khi = N - 1.; }   // close to the burst any spoke can reach (leaving some out made dark holes there)
  float w = .0035 + R * .008, life = 1. - t / 2.6; life *= life;
  vec3 col = tint(gold(.55 + .45 * h11(s * 3.7)), h11(s * 5.3));
  float o = 0., tro = 0., sp = spark(p, s);
  for(int j = 0; j < 41 + uNU; j++){ float k = klo + float(j); if(k > khi) break; k = mod(k, N); float hk = h11(k * 1.37 + s * 11.);
    float ang = (k + (hk - .5) * .35) / N * TAU; vec2 dir = vec2(cos(ang), sin(ang)); float m = .7 + .45 * hk;
    float tw = t > 1.1 ? step(.35, h11(k + floor(uTime * 24.) * .73 + s)) : 1.;   // crackles as it dies
    vec2 P0 = dir * reachAt(t, R) * m + gravAt(t);
    o += exp(-length(d - P0) / w) * 2. * tw;
    for(int i = 1; i <= 5 + uNU; i++){ float tk = max(t - tau * float(i) / 5., 0.);
      vec2 P = dir * reachAt(tk, R) * m + gravAt(tk);
      tro += exp(-sdSeg(d, P0, P) / (w * (.7 + uFwTrail * .5))) * (1.1 - float(i) * .17 * (1. - .65 * uFwTrail)) * mix(1., ss(.0, .3, tk), ss(.5, 1., t)) * tw * sp; P0 = P; if(tk <= 0.) break; } }   // once it has hung a while, the part of the streak nearest the burst has burnt out
  vec3 hot = mix(vec3(1., .97, .9), col, ss(0., .45, t));        // white-hot first, then its colour
  float tg = 1.15 + uFwTrail * uFwTrail * 1.8;                                  // top of the Trails fader: bright, wide streaks that hang in the air longer
  return hot * (o * life + tro * tg * pow(max(life, 0.), 1. - .6 * uFwTrail)) + vec3(1., .9, .7) * exp(-t * 14.) * exp(-length(d) / (.03 + R * .06)) * 1.3; }
// ── the Odeology owl as fireworks ──
float cr2(vec2 a, vec2 b){ return a.x * b.y - a.y * b.x; }
float owlDots(float len){ return max(2., floor(len * 46.)); }      // sparks per owl line
// BURST → OWL – it goes off as a round shell, and the same sparks fly on until they stand as the owl
float owlR(vec2 Y, float t){ float r = length(Y); return r * (1. - exp(-1.25 * max(t, 0.) / max(r, .02))); }   // every spark leaves at the same speed (a round burst) and brakes until it stops on its own spot in the owl – never moves backwards
// one spark of the owl after it has landed: it flickers softly, sinks a little and burns out at its own moment – so the owl fades like real embers instead of switching off
float owlLife(float id, float t, float s){ float h = h11(id * .37 + s * 1.3), die = 2. + h * .55;
  return (1. - ss(die - .85, die, t)) * (t > 1.1 ? .7 + .3 * sin(uTime * (18. + h * 14.) + id * 7.1) : 1.); }
vec2 owlSag(float id, float t){ float k = max(t - 1.05, 0.); return vec2(0., -(.05 + .09 * h11(id * 2.3)) * k * k); }
vec3 owlMorph(vec2 p, vec2 c, float t, float s, float R){
  vec3 burst0 = shell(p, c, t, s, R * .8) * (1. - ss(.15, .55, t));   // the bursting charge: a quick round flash of sparks that burn out while the owl forms
  float rc = R * 1.25; vec2 d = p - c - gravAt(t) * .5;
  if(abs(d.x) > rc * .62 + .06 || d.y > rc * .58 + .06 || d.y < -rc * .58 - .1) return burst0;
  vec2 q = d / rc; q.x = -abs(q.x); float lq = length(q); vec2 u = q / max(lq, 1e-5);
  float tau = trailT() * .7, w = (.0032 + R * .006) / rc, head = 0., tr = 0., set = ss(.8, 1.05, t);
  for(int k = 0; k < OWLN + uNU; k++){ vec2 A = OWL[k].xy, e = OWL[k].zw - A; float n = owlDots(length(e)) * .42, le = length(e);
    float den = cr2(u, e);
    if(abs(den) > .4 * le){ float mu = cr2(A, u) / den;                              // the spark that flies along this pixel's ray
      if(mu >= 0. && mu <= 1. && cr2(A, e) / den > 0.){ float j = floor(mu * n); vec2 Y = A + e * (j + .5) / n, uy = normalize(Y);
        float id = float(k) * 31. + j, lv = owlLife(id, t, s); vec2 sg = owlSag(id, t) / rc;
        vec2 P0 = uy * owlR(Y, t) + sg, P1 = uy * owlR(Y, t - tau);
        head += exp(-length(q - P0) / w) * lv;
        tr += exp(-sdSeg(q, P1, P0) / (w * .4)) * (1. - set) * ss(.15, .5, abs(den) / le) * lv; } }   // streaks only while flying, and not on lines that point at the centre (they'd join up)
    else for(int j = 0; j < 12 + uNU; j++){ if(float(j) >= n) break;                       // lines pointing at the centre: their sparks fly the same way, one by one
      float id = float(k) * 31. + float(j); vec2 Y = A + e * (float(j) + .5) / n;
      head += exp(-length(q - normalize(Y) * owlR(Y, t) - owlSag(id, t) / rc) / w) * owlLife(id, t, s); } }
  vec3 col = tint(gold(.65 + .35 * h11(s * 3.7)), h11(s * 5.3));
  vec3 hot = mix(mix(vec3(1., .97, .9), col, ss(0., .45, t)), col * vec3(1., .55, .3), ss(1.5, 2.4, t));   // white-hot → gold → glowing embers
  return burst0 + hot * (head * 1.8 + tr * .45 * spark(p, s)) + vec3(1., .95, .85) * exp(-abs(t - .95) * 10.) * head * .45
       + vec3(1., .9, .7) * exp(-t * 14.) * exp(-length(d) / (.03 + R * .06)) * 1.3; }
// PEONY OWL – a real shell whose sparks fly out and land exactly on the owl's lines, each with its own streak
vec3 owlPeony(vec2 p, vec2 c, float t, float s, float R){
  float rc = reachAt(t, R) * 1.3, f = reachAt(max(t - trailT() * .6, 0.), R) * 1.3 / max(rc, 1e-4);
  vec2 d = p - c - gravAt(t); if(rc < .004 || abs(d.x) > rc * .58 + .05 || abs(d.y) > rc * .52 + .05) return vec3(0);
  vec2 q = d / rc; q.x = -abs(q.x); float lq = length(q); vec2 u = q / max(lq, 1e-5);
  float w = (.0032 + R * .006) / rc, head = 0., tr = 0.;
  for(int k = 0; k < OWLN + uNU; k++){ vec2 A = OWL[k].xy, B = OWL[k].zw, e = B - A; float n = owlDots(length(e));
    float mp = clamp(dot(q - A, e) / dot(e, e), 0., 1.); vec2 X = A + e * (floor(mp * n) + .5) / n;
    float id = float(k) * 31. + floor(mp * n);
    float tw = t > 1.05 ? step(.4, h11(id + floor(uTime * 22.) * .61 + s)) : 1.;
    head += exp(-length(q - X) / w) * tw;
    float den = cr2(u, e); if(abs(den) > 1e-4){ float mu = cr2(A, u) / den, la = cr2(A, e) / den;
      if(mu >= 0. && mu <= 1. && la > 0.){ vec2 Y = A + e * (floor(mu * n) + .5) / n; tr += exp(-sdSeg(q, Y * f, Y) / (w * .6)) * tw; } } }
  float life = 1. - t / 2.6; life *= life;
  vec3 col = tint(gold(.6 + .4 * h11(s * 3.7)), h11(s * 5.3)), hot = mix(vec3(1., .97, .9), col, ss(0., .45, t));
  return hot * (head * 1.8 + tr * .7 * spark(p, s)) * life + vec3(1., .9, .7) * exp(-t * 14.) * exp(-length(d) / (.03 + R * .06)) * 1.3; }
// GOLD-RAIN OWL – the owl in gold sparks that slowly drip, long golden tails hanging down like a willow
vec3 owlWillow(vec2 p, vec2 c, float t, float s, float R){
  float rc = reachAt(t * 1.6, R) * 1.25, drop = min(t * .16, .22) * (.6 + uFwTrail);
  vec2 d = p - c - gravAt(t) * .35; if(rc < .004 || abs(d.x) > rc * .58 + .05 || d.y > rc * .52 + .05 || d.y < -rc * .52 - drop - .05) return vec3(0);
  vec2 q = d / rc; q.x = -abs(q.x); float w = (.003 + R * .0055) / rc, head = 0., tail = 0., L = drop / rc;
  for(int k = 0; k < OWLN + uNU; k++){ vec2 A = OWL[k].xy, e = OWL[k].zw - A; float n = owlDots(length(e)) * .7;
    float mp = clamp(dot(q - A, e) / dot(e, e), 0., 1.); vec2 X = A + e * (floor(mp * n) + .5) / n; float id = float(k) * 31. + floor(mp * n);
    float tw = t > .9 ? .35 + .65 * step(.45, h11(id + floor(uTime * 20.) * .53 + s)) : 1.;
    head += exp(-length(q - X) / w) * tw;
    if(abs(e.x) > 1e-4){ float mu = (q.x - A.x) / e.x; if(mu >= 0. && mu <= 1.){
      vec2 Y = A + e * (floor(mu * n) + .5) / n; float dy = Y.y - q.y;
      if(dy > 0. && dy < L) tail += exp(-abs(q.x - Y.x) / (w * .55)) * (1. - dy / L) * (1. - dy / L); } } }
  float life = 1. - ss(1.4, 2.6, t);
  vec3 col = mix(vec3(1., .78, .4), tint(gold(.6), h11(s * 5.3)), .35), hot = mix(vec3(1., .97, .9), col, ss(0., .4, t));
  return hot * (head * 1.6 + tail * .6 * spark(p, s)) * life + vec3(1., .9, .7) * exp(-t * 14.) * exp(-length(d) / (.03 + R * .06)) * 1.3; }
// owl style from the New Year sheet: 0 burst → owl · 1 peony · 2 gold rain · 3 a mix of all three
vec3 owlFw(vec2 p, vec2 c, float t, float s, float R){
  float st = uOwlStyle > 2.5 ? floor(h11(s * 23.9 + .7) * 2.999) : uOwlStyle;
  return st < .5 ? owlMorph(p, c, t, s, R) : st < 1.5 ? owlPeony(p, c, t, s, R) : owlWillow(p, c, t, s, R); }
// one firework: rocket first when t < 0, then the burst. Owl logo fader = how many of them are owls
vec3 burst(vec2 p, vec2 c, float t, float s, float R){
  if(t < 0.) return rocket(p, c, t, s);
  if(t > 2.6) return vec3(0);
  return uSpeed > .02 && h11(s * 17.3 + 3.1) < (uSpeed - .02) / .97 ? owlFw(p, c, t, s, R * 1.1) : shell(p, c, t, s, R); }   // all the way down = no owls at all
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float L = uCdLeft, el = -L;
  float lanes = 3. + floor(uDensity * 7.);
  if(L > 0.){
    float l10 = ss(10.5, 0., L), l60 = ss(60., 0., L);
    float ts = 1. - fract(L);                                            // seconds since this number appeared
    float punch = L < 10.5 ? exp(-ts * 7.) * (.3 + .35 * l10) : 0.;       // the last ten numbers punch in
    vec2 t = cdText(p, 1. + punch);
    vec3 fill = mix(goldFill(p, .18), vec3(1., .97, .92), l10 * l10 * .55 + punch * .7);   // white-hot at the very end
    c += fill * t.x + tint(gold(.55), .6) * t.y * (.3 + .5 * l10 + punch) * uCdFade;
    if(L < 10.5){ float rr = length((p - cdC()) * vec2(.35, 1.));                // a ring goes out on every tick
      c += tint(gold(.9), .9) * exp(-abs(rr - ts * 1.1) / .012) * (1. - ts) * (1. - ts) * l10; }
    c += tint(gold(.8), h11(floor(p.x * 46.))) * glitter(p, .02 + uDensity * .08 + l60 * .12 + l10 * .25) * (.6 + l10);
    if(L < .8) for(int i = 0; i < 10 + uNU; i++){ float fi = float(i); if(fi >= lanes) break;   // the salvo's rockets are already on their way up
      c += rocket(p, vec2((fi + .5) / lanes * A, .5 + .25 * h11(fi * 5.1)), -L - fi * .14, -1. - fi); }
  } else {
    c += vec3(1., .95, .85) * exp(-el * 4.) * 1.4;                       // midnight: white flash
    vec2 t = cdText(p, 1. + .25 * exp(-el * 3.));
    c += (goldFill(p, .25) * t.x + tint(gold(.55), .6) * t.y * .45) * uCdFade * ss(.15, .9, el);
    c += tint(gold(.8), .5) * glitter(p, .1 + uDensity * .15) * .8; }
  // every firework goes through ONE loop, so the shader holds the firework code only once (a shader with it copied in
  // six places took the browser ages to build). Jobs 0–19: fingers (each with the shell before it still fading),
  // jobs 20–39: after midnight the salvo across the width, then the lanes that keep firing (again with the last one fading)
  for(int j = 0; j < 40 + uNU; j++){
    int which = j - (j / 2) * 2; vec2 cc; float tt, sd, R, am = 1.;
    if(j < 20){ int i = j / 2; if(uCdTouch < .5 || i >= uTN) continue;
      am = uT[i].z; float ag = uT[i].w; if(am <= .01 || (which == 1 && ag <= 1.6)) continue;
      tt = mod(ag, 1.6) + float(which) * 1.6; cc = tp(i); sd = float(i) * 13. + floor(ag / 1.6) - float(which); R = .3 + uSize * .2; }
    else { if(L > 0.) break; float fi = float((j - 20) / 2); if(fi >= lanes) break;
      float P = 2.1 + h11(fi * 3.3) * 1.4, sal = el - fi * .14, n;
      if(sal < 2.6){ if(which == 1) continue; tt = sal; n = -1. - fi; cc = vec2((fi + .5) / lanes * A, .5 + .25 * h11(fi * 5.1)); }
      else { float lt = el - 2. + h11(fi * 9.7) * P; n = floor(lt / P) - float(which); tt = mod(lt, P) - .75 + float(which) * P;   /* rocket first */
        cc = vec2((.06 + .88 * h11(n * 3.1 + fi * 1.7)) * A, .42 + .4 * h11(n * 5.9 + fi * 2.3)); }
      sd = h11(n * 1.91 + fi * 7.3) + fi; R = .28 + .25 * h11(n * 2.7 + fi) + uSize * .2; }
    c += burst(p, cc, tt, sd, R) * am; }
  return c; }` },
// ───────────── TECHNO (self-running, and fingers add to it) ─────────────
  { id: 't_tunnel', name: 'Tunnel', cat: 'techno', selfrun: true, knobs: { size: 'Thickness', flow: 'Turn', density: 'Depth' }, src: TK + `
vec3 fx(vec2 uv){ vec2 p = asp(uv) - ctr(); float hold = anyTouch(); p *= rot(FT * .6 + hold * sin(T * 3.) * .15);
  float d = max(abs(p.x) / max(A * .5, .5), abs(p.y) / .5);                 // a frame that follows the screen's shape
  float N = 1.5 + uDensity * 4.; float q = log(max(d, 1e-3)) * N + beats() * (.5 + hold * 1.5);   // holding a finger = warp speed
  float f = fract(q); float w = .03 + uSize * .25;
  float line = ss(w, 0., f) + ss(1. - w * .3, 1., f);
  float id = floor(q); float k = kick(4.);
  return pal(fract(id * .37) * .7 + .3 + hold * .2) * line * (.35 + .65 * k * step(mod(id, 2.), .5) + .35 * (1. - step(mod(id, 2.), .5)) + hold * .5) * ss(.02, .25, d) * 1.4; }` },

  { id: 't_circles', name: 'Circle waves', cat: 'techno', selfrun: true, knobs: { size: 'Spacing', flow: 'Drift', speed: 'Growth', density: 'Sources' }, src: TK + `
vec3 ringsAt(vec2 p, vec2 e, float off, float gap, float w, float gain){ vec3 c = vec3(0);
  for(int k = 0; k < 6; k++){ float age = gPh() + float(k) + off; float r = length(p - e) - age * gap;
    float l = exp(-abs(r) / w) + .3 * exp(-abs(r) / (w * 5.)); c += pal(1. - age / 6.) * l * max(0., 1. - age / 6.) * (k == 0 ? 1. + gKick(6.) : 1.) * gain; }
  return c; }
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0);
  float E = 1. + floor(uDensity * 5.); float gap = .05 + uSize * .3; float w = .004 + uSize * .01;
  for(int i = 0; i < 6; i++){ if(float(i) >= E) break; float fi = float(i);
    vec2 e = vec2((fi + .5) / E * A, .5 + sin(F1 * .9 + fi * 2.) * .25 * uFlow);
    c += ringsAt(p, e, mod(fi, 2.) * .5, gap, w, 1. - anyTouch() * .5); }
  // every finger is its own source, brighter, with a fast ring born when you touch down
  for(int i = 0; i < 10; i++){ if(i >= uTN) break; float am = uT[i].z; if(am < .01) continue; vec2 q = tp(i);
    c += ringsAt(p, q, 0., gap, w * 1.5, 1.4 * am);
    float r = length(p - q) - uT[i].w * .8; c += pal(1.) * exp(-abs(r) / (w * 2.)) * exp(-uT[i].w * 2.) * am * 2.; }
  return c; }` },

  { id: 't_blobs', name: 'Blobs', cat: 'techno', selfrun: true, knobs: { size: 'Size', flow: 'Twist', density: 'Count' }, src: TK + `
vec3 fx(vec2 uv){ vec2 p = asp(uv); float field = 0.; float N = 3. + floor(uDensity * 9.); vec2 tc = tcenter(); float held = anyTouch();
  for(int i = 0; i < 12; i++){ if(float(i) >= N) break; float fi = float(i);
    vec2 b = vec2((.5 + .45 * sin(T * (.13 + h11(fi) * .2) + fi * 1.7)) * A, .5 + .4 * sin(T * (.17 + h11(fi + 3.) * .2) + fi * 2.3));
    b = mix(b, tc + vec2(cos(T + fi * 2.), sin(T * 1.3 + fi)) * .12, held * .6);     // fingers pull the swarm in
    float r = (.05 + uSize * .18) * (1. + .5 * sin(beats() * PI * .5 + fi) + .6 * kick(5.) * step(.5, h11(fi + uBeatCount)));
    vec2 d = p - b; d += vec2(sin(d.y * 20. + T), cos(d.x * 20. - T)) * .01 * uFlow;
    field += r * r / max(dot(d, d), 1e-5); }
  // each finger is a big blob that swells the longer you hold
  for(int i = 0; i < 10; i++){ if(i >= uTN) break; float am = uT[i].z; if(am < .01) continue;
    float r = (.06 + uSize * .2) * (1. + min(uT[i].w, 3.) * .25 + .4 * kick(5.)) * am; vec2 d = p - tp(i); field += r * r / max(dot(d, d), 1e-5); }
  float edge = ss(.7, 1., field) - ss(1., 1.6, field) * .55;
  return pal(clamp(field * .35, 0., 1.)) * (edge * 1.4 + ss(1., 3., field) * .5); }` },

  { id: 't_laser', name: 'Laser scan', cat: 'techno', selfrun: true, knobs: { size: 'Glow', flow: 'Angles', density: 'Lines' }, src: TK + `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float M = 1. + floor(uDensity * 7.); float bar = floor(uBar + uBeatCount / 4.);
  float auto_ = 1. - anyTouch() * .6;
  for(int i = 0; i < 8; i++){ if(float(i) >= M) break; float fi = float(i);
    float ang = (h11(fi + bar * 7.) - .5) * PI * uFlow + (mod(fi, 2.) < .5 ? 0. : PI * .5) * step(.5, uFlow);
    vec2 n = vec2(cos(ang), sin(ang)); float span = abs(n.x) * A + abs(n.y);
    float pos = (fract(uBar * (1. + mod(fi, 3.)) + fi / M) - .5) * span * 1.2;
    float d = abs(dot(p - vec2(A * .5, .5), n) - pos);
    c += pal(.5 + .5 * fi / M) * (exp(-d * 350.) * 1.6 + exp(-d * (60. - uSize * 50.)) * .5) * auto_; }
  // fingers aim lasers: beams fan out from the floor and cross exactly where you touch
  for(int i = 0; i < 10; i++){ if(i >= uTN) break; float am = uT[i].z; if(am < .01) continue; vec2 q = tp(i);
    for(int k = 0; k < 4; k++){ float fk = float(k); vec2 src = vec2((fk + .5) / 4. * A, 0.); vec2 dir = normalize(q - src);
      float d = sdSeg(p, src, src + dir * 4.); c += pal(.7 + .3 * fk / 4.) * (exp(-d * 400.) * 2. + exp(-d * 40.) * .25) * am * (.7 + .3 * kick(4.)); }
    c += pal(1.) * exp(-length(p - q) * 30.) * am; }
  return c * (.75 + .5 * kick(3.)); }` },

  { id: 't_glitch', name: 'Glitch blocks', cat: 'techno', selfrun: true, knobs: { size: 'Blocks', flow: 'Chaos', density: 'Rows' }, src: TK + `
vec3 fx(vec2 uv){ float rows = 4. + floor(uDensity * 28.); float cols = 2. + floor(uSize * 14.); vec3 nn = nearest(asp(uv));
  float local = exp(-nn.x * 4.) * nn.y;                                       // glitch goes wild around your fingers
  vec2 g = floor(vec2(uv.x * cols * A / 2., uv.y * rows)); float t = uBeatCount + floor(uBeat * (4. + local * 12.)) * step(.6, uFlow + local);
  float r = h21(g + t * 13.1); float on = step(.55 - uFlow * .35 - local * .4, r);
  float shift = (h21(vec2(g.y, t)) - .5) * (.3 + local * .5) * on;
  vec2 q = vec2(uv.x + shift, uv.y);
  float base = .5 + .5 * sin(q.x * 12. * A + T * 2. + floor(q.y * rows) * 1.3);
  vec3 col = vec3(pal(base).r, pal(fract(base + .1 * on)).g, pal(fract(base + .2 * on)).b);
  float inv = step(.9 - local * .4, r) * max(kick(3.), local);
  return mix(col * (.25 + .75 * on), pal(1.) - col * .5, inv) * (.6 + .4 * kick(2.) + local * .6); }` },

  { id: 't_grid', name: 'Pulse grid', cat: 'techno', selfrun: true, knobs: { size: 'Gap', flow: 'Pattern change', density: 'Cells' }, src: TK + `
vec3 fx(vec2 uv){ float N = 3. + floor(uDensity * 13.); vec2 p = asp(uv); vec2 gi = floor(p * N); vec2 f = fract(p * N);
  float mode = mod(floor(uBeatCount / (4. - floor(uFlow * 3.))), 4.); float v = 0.; vec2 cc = floor(vec2(A * .5, .5) * N);
  if(mode < 1.) v = step(.5, mod(gi.x + gi.y + uBeatCount, 2.));
  else if(mode < 2.) v = step(.7, fract((gi.x + gi.y) / 8. - beats() * .25));
  else if(mode < 3.) v = step(.75, h21(gi + uBeatCount * 3.1));
  else { float d = length(gi - cc); v = exp(-abs(d - uBeat * 8.) * 1.5); }
  // cells under your fingers light up and ripple out from them
  for(int i = 0; i < 10; i++){ if(i >= uTN) break; float am = uT[i].z; if(am < .01) continue; float d = length(gi - floor(tp(i) * N));
    v = max(v, (step(d, .5) + exp(-abs(d - uT[i].w * 6.) * 1.2) * exp(-uT[i].w * .7) + exp(-abs(d - uBeat * 5.) * 1.5) * .6) * am); }
  float gap = .05 + uSize * .35; float cell = ss(0., .04, f.x - gap * .5) * ss(0., .04, f.y - gap * .5) * ss(0., .04, 1. - gap * .5 - f.x) * ss(0., .04, 1. - gap * .5 - f.y);
  return pal(h21(gi) * .5 + .5 * v) * min(v, 1.5) * cell * (.4 + .6 * kick(3.)) * 1.3; }` },

  { id: 't_bars', name: 'Wave bars', cat: 'techno', selfrun: true, knobs: { size: 'Width', flow: 'Wave', density: 'Bars' }, src: TK + `
vec3 fx(vec2 uv){ float N = 8. + floor(uDensity * 56.); float x = uv.x * N; float i = floor(x);
  float h = .15 + .35 * (.5 + .5 * sin(i * .35 * (1. + uFlow * 2.) + T * 2.)) + .35 * kick(3. + h11(i) * 4.) * h11(i + uBeatCount); h *= 1. - .4 * anyTouch();
  // fingers push the bars: height follows how far from the middle you touch, spreading out from your finger
  for(int k = 0; k < 10; k++){ if(k >= uTN) break; float am = uT[k].z; if(am < .01) continue; float dx = abs((i + .5) / N - uT[k].x) * A;
    h = max(h, (.55 + abs(uT[k].y - .5) * .9) * exp(-dx * dx * 6.) * am + .1 * kick(4.)); }
  float y = abs(uv.y - .5) * 2.;
  float bar = ss(.5 - (.1 + uSize * .35), .5 - (.1 + uSize * .35) + .03, .5 - abs(fract(x) - .5));
  float seg = step(.25, fract(y * 12.));
  return pal(y / max(h, .01) * .8) * step(y, h) * bar * mix(1., seg, .6) * 1.3; }` },

  { id: 't_truchet', name: 'Truchet', cat: 'techno', selfrun: true, knobs: { size: 'Line width', flow: 'Current', density: 'Tiles' }, src: TK + `
vec3 fx(vec2 uv){ float N = 2. + floor(uDensity * 8.); vec2 pa = asp(uv); vec2 p = pa * N; vec2 g = floor(p); vec2 f = fract(p) - .5;
  vec3 nn = nearest(pa); float near = exp(-nn.x * 5.) * nn.y;                  // tiles near a finger flip fast and run hot
  float flip = step(.5, h21(g + floor(beats() / 2. * (1. + near * 3.)) * 17.)); if(flip > .5) f.x = -f.x;
  vec2 a = f - vec2(.5, .5) * sign(f.x + f.y + 1e-4); float d = abs(length(a) - .5);
  float w = .02 + uSize * .12 + near * .04; float line = ss(w, w * .3, d);
  float ang = atan(a.y, a.x); float dash = .5 + .5 * sin(ang * 8. - (F1 * 6. + T * near * 20.) + (g.x + g.y));
  return pal(h21(g) * .6 + .4 * dash + near * .3) * line * mix(1., dash, uFlow * .8) * (.5 + .5 * kick(3.) + near) * 1.4; }` },

  { id: 't_speed', name: 'Speed lines', cat: 'techno', selfrun: true, knobs: { size: 'Length', flow: 'Speed', density: 'Rows' }, src: TK + `
vec3 fx(vec2 uv){ float rows = 6. + floor(uDensity * 50.); float r = floor(uv.y * rows);
  float boost = 0.; for(int i = 0; i < 10; i++){ if(i >= uTN) break; float am = uT[i].z; boost = max(boost, exp(-abs(uv.y - uT[i].y) * 12.) * am); }   // rows by your finger go to warp
  float sp = (.3 + h11(r) * 1.2) * (.5 + uFlow * 2.) * (1. + 2. * kick(4.) + boost * 4.);
  float x = uv.x * A * 3. + T * sp * 1.5 + h11(r * 3.7) * 9.; float cell = floor(x); float fx_ = fract(x);
  float on = step(.4 - boost * .3, h11(cell + r * 31.)); float len = .15 + uSize * .8 + boost * .3;
  float streak = ss(len, 0., 1. - fx_) * on; float lane = ss(.5, .2, abs(fract(uv.y * rows) - .5));
  return pal(.3 + .7 * (1. - fx_) + boost * .2) * streak * lane * (1.5 + boost); }` },

  { id: 't_hex', name: 'Hex pulse', cat: 'techno', selfrun: true, knobs: { size: 'Edge', heat: 'Shape', flow: 'Size', speed: 'Rate', density: 'Cells' },
    steps: { speed: [[.143, '64 beats'], [.286, '32 beats'], [.429, '16 beats'], [.571, '8 beats'], [.714, '4 beats'], [.857, '2 beats'], [1.01, '1 beat']], heat: [[.2, 'Hexagon'], [.4, 'Triangle'], [.6, 'Square'], [.8, 'Circle'], [1.01, 'Diamond']] }, src: TK + `
vec3 palN(float t){ return pal(t - (uHeat - .5) * .7); }               /* Heat is the Shape here, so keep the colours where they were */
vec3 fx(vec2 uv){ float N = 4. + floor(uDensity * 16.); vec2 p = asp(uv) * N; vec2 c; float ed;   /* c = cell centre, ed = distance to the cell's edge (0 at the edge) */
  if(uHeat < .2){ const vec2 s = vec2(1., 1.7320508);                    /* hexagons */
    vec4 hc = floor(vec4(p, p - vec2(.5, 1.)) / s.xyxy) + .5; vec4 h = vec4(p - hc.xy * s, p - (hc.zw + .5) * s);
    vec4 hx = dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, hc.xy) : vec4(h.zw, hc.zw + .5);
    c = hx.zw * s / N; vec2 q = abs(hx.xy); ed = .5 - max(dot(q, s * .5), q.x); }
  else if(uHeat < .4){ vec2 g = floor(p); vec2 f = fract(p); bool up = f.x + f.y > 1.;   /* triangles */
    c = (g + (up ? vec2(2. / 3.) : vec2(1. / 3.))) / N; ed = min(min(min(f.x, f.y), min(1. - f.x, 1. - f.y)), abs(f.x + f.y - 1.) * .7071); }
  else { vec2 g = floor(p); vec2 f = fract(p) - .5; c = (g + .5) / N;  /* squares, circles, diamonds */
    ed = uHeat < .6 ? .5 - max(abs(f.x), abs(f.y)) : uHeat < .8 ? .45 - length(f) : .5 - (abs(f.x) + abs(f.y)); }
  float sp = .6 + uFlow * 1.5; float dist = length(c - vec2(A * .5, .5));   /* Size: how far a wave travels */
  float P = exp2(6. - min(6., floor(uSpeed * 7.)));          /* Rate: a wave every 64, 32, 16, 8, 4, 2 or 1 beats – follows the BPM */
  float ph = fract((uBeatCount + uBeat) / P);
  float wave = (exp(-abs(dist - ph * sp) * 6.) + exp(-abs(dist - (ph + 1.) * sp) * 6.) * .4) * (1. - anyTouch());
  // every finger sends its own wave when it lands, and keeps pulsing from there while held
  for(int i = 0; i < 10; i++){ if(i >= uTN) break; float am = uT[i].z; if(am < .01) continue; float d = length(c - tp(i));
    float wb = uT[i].w * uBpm / 60. / P;   /* a finger's own wave travels at the same pace as the Rate */
    wave += exp(-abs(d - wb * sp) * 6.) * exp(-wb * 2.) * am * 1.5
          + (exp(-abs(d - ph * sp) * 6.) + exp(-abs(d - (ph + 1.) * sp) * 6.) * .4) * am + exp(-d * 18.) * am; }
  float inside = step(0., ed); float rim = ss(.02 + uSize * .12, 0., ed) * inside;
  return palN(clamp(wave, 0., 1.)) * (wave * (1. - rim * .6) + rim * .15) * inside * 1.4; }` },

  { id: 't_dots', name: 'Dot wave', cat: 'techno', selfrun: true, knobs: { size: 'Dot size', flow: 'Wave type', density: 'Dots' }, src: TK + `
vec3 fx(vec2 uv){ float N = 10. + floor(uDensity * 50.); vec2 p = asp(uv) * N; vec2 g = floor(p) + .5; vec2 cp = g / N;
  float d = length(cp - ctr()); float wv = mix(sin(d * 12. - T * 3.), sin(cp.x * 8. + T * 2.) * cos(cp.y * 6. - T * 1.5), uFlow);
  float v = .5 + .5 * wv; v = v * (.6 + .4 * kick(3.));
  // a lens under each finger: dots swell up and glow where you touch
  for(int i = 0; i < 10; i++){ if(i >= uTN) break; float am = uT[i].z; if(am < .01) continue; float dd = length(cp - tp(i)); v = max(v, exp(-dd * dd * 40.) * am * 1.3); }
  float r = length(p - g); float rad = min(v, 1.3) * (.25 + uSize * .45);
  return pal(min(v, 1.)) * ss(rad, rad - .08, r) * 1.4; }` },

  // ── dark techno ──
  { id: 'd_beam', name: 'Dark beam', cat: 'techno', selfrun: true, knobs: { size: 'Width', flow: 'Sweep', density: 'Beams' }, src: DK + `
vec3 fx(vec2 uv){ vec2 p = asp(uv); float M = 1. + floor(uDensity * 3.); float w = .004 + uSize * .05; vec3 c = vec3(0);
  float k = kick(5.);                                                    /* slow sweep through the dark, hard hit on the kick */
  for(int i = 0; i < 4; i++){ if(float(i) >= M) break; float fi = float(i);
    float x = (.5 + .5 * sin(F1 * .15 + fi * 2.4)) * A; float d = abs(p.x - x);
    c += ink() * (exp(-d / w) * (.25 + 1.3 * k) + exp(-d / (w * 8.)) * .08 * fog(p)); }
  ${LOOP(`float d = abs(p.x - q.x); c += ink() * (exp(-d / w) * (.5 + k) + exp(-d / (w * 6.)) * .12) * am;`)}   /* your finger holds a beam where it is */
  return c * (1. - anyTouch() * .4 * step(.5, M)); }` },

  { id: 'd_pulse', name: 'Pulse in the dark', cat: 'techno', selfrun: true, knobs: { size: 'Flash length', density: 'Every' }, steps: { density: [[.33, '4 beats'], [.66, '2 beats'], [1.01, '1 beat']] }, src: DK + `
vec3 fx(vec2 uv){ vec2 p = asp(uv); float bt = uBeatCount + uBeat; float P = uDensity < .33 ? 4. : uDensity < .66 ? 2. : 1.;
  float ph = fract(bt / P) * P; float fl = exp(-ph * (30. - uSize * 26.)) * uPulse;   /* black, then one short hard white hit */
  float vig = .03 * exp(-length(p - vec2(A * .5, .5)) * 2.);
  vec3 c = ink() * (fl * (1. - anyTouch() * .7) + vig);
  ${LOOP(`float t0 = floor((bt - ag * uBpm / 60.) * 2. + .5) / 2.; float pf = fract((bt - t0) / P) * P; float f2 = exp(-pf * (30. - uSize * 26.)) * uPulse;
    c += ink() * f2 * exp(-length(p - q) * 2.5) * 1.4 * am;`)}    /* each finger: its own hit, around where you touch */
  return c; }` },

  { id: 'd_static', name: 'Static', cat: 'techno', selfrun: true, knobs: { size: 'Grain', flow: 'Scanlines', density: 'Amount' }, src: DK + `
vec3 fx(vec2 uv){ vec2 p = asp(uv); float t = floor(uTime * 24.);
  float g = h21(floor(uv * uRes / (1. + uSize * 5.)) + t * 13.7);                 /* film grain at 24 fps */
  float lines = mix(1., .55 + .45 * step(.5, fract(uv.y * uRes.y / 3.)), uFlow);
  float roll = exp(-abs(fract(uv.y + uTime * .07) - .5) * 30.) * .6;               /* a slow rolling bar, like an old CCTV feed */
  float tear = step(.985, h11(floor(uv.y * 40.) + t)) * kick(3.);
  float v = step(1. - uDensity * .3, g) * (.25 + .75 * kick(4.)) + roll * g + tear;
  ${LOOP(`v += exp(-length(p - q) * 6.) * g * 1.5 * am;`)}
  return ink() * v * lines * .8; }` },

  { id: 'd_blocks', name: 'Industrial', cat: 'techno', selfrun: true, knobs: { size: 'Gap', density: 'Rows' }, src: DK + `
vec3 fx(vec2 uv){ float N = 2. + floor(uDensity * 10.); float r = floor(uv.y * N); float f = fract(uv.y * N); float bt = uBeatCount + uBeat;
  float on = step(.62, h21(vec2(r, uBeatCount)));                                  /* a few heavy rows slam in on each beat */
  float slide = ss(0., .12, uBeat);                                                /* pushed in from the side */
  float side = h11(r + uBeatCount * 7.) < .5 ? uv.x : 1. - uv.x;
  float body = step(side, slide) * on;
  float gap = .04 + uSize * .3; float edge = step(gap * .5, f) * step(f, 1. - gap * .5);
  ${LOOP(`if(floor(uT[i].y * N) == r) body = max(body, am);`)}                     /* the row under your finger stays lit */
  return ink() * body * edge * (.35 + .65 * kick(3.)) * 1.1; }` },

  { id: 'd_cones', name: 'Smoke beams', cat: 'techno', selfrun: true, knobs: { size: 'Width', flow: 'Swing', density: 'Lamps', heat: 'Dark' }, src: DK + `
vec3 palK(float t){ return pal(t - (uHeat - .5) * .7); }   /* Heat is Dark here, so keep the colours where they were */
float dk(float x){ float t = uHeat - .5; return t > 0. ? max(x - t * .8, 0.) / (1. - t * .8) : x * (1. - t * 1.6); }   /* Dark: up = only the thick parts stay, down = fuller */
vec3 cone(vec2 p, vec2 src, vec2 dir, float w){ vec2 d = p - src; float along = dot(d, dir); if(along <= 0.) return vec3(0);
  float across = abs(d.x * dir.y - d.y * dir.x); float spread = w + along * (.04 + uSize * .2);
  return palK(.85) * exp(-across * across / (spread * spread)) * exp(-along * .6) * (.35 * (1. - max(uHeat - .5, 0.) * 1.4) + .9 * dk(fog(p))); }
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float M = 4. + floor(uDensity * 20.); float at = anyTouch();
  for(int k = 0; k < 24; k++){ if(float(k) >= M) break; float fk = float(k);
    vec2 src = vec2((fk + .5) / M * A, 1.02);                                       /* a fixed rig of lamps along the top */
    float idleA = sin(F1 * .12 + fk * .7) * (.15 + uFlow * .5);                     /* no fingers: a slow, dim sweep */
    vec2 dir = vec2(sin(idleA), -cos(idleA)); float sw = .5 - .5 * cos(((uBeatCount + uBeat) / 2. + fk / M) * TAU);   /* soft fade in and out with the music, rolling along the rig */
    float lvl = .45 * sw * (1. - at);
    float best = 0.; vec2 aim = vec2(0);
    for(int i = 0; i < 10; i++){ if(i >= uTN) break; float am = uT[i].z; if(am < .01) continue;
      float near = exp(-abs(tp(i).x - src.x) * 2.5) * am;                           /* lamps close to your finger light up… */
      if(near > best){ best = near; aim = tp(i); } }
    if(best > .01){ dir = normalize(mix(dir, normalize(aim - src), ss(0., .3, best))); lvl += best * (.45 + .4 * sw); }   /* …and turn to point at it */
    c += cone(p, src, dir, .01) * lvl;
    c += palK(.85) * exp(-length(p - vec2(src.x, .985)) * 90.) * (.3 + lvl);             /* the lamp itself */
  }
  return c * .9; }` },

  { id: 'd_ridge', name: 'Ridgelines', cat: 'techno', selfrun: true, knobs: { size: 'Height', flow: 'Ring', speed: 'Bounce', density: 'Lines' }, src: DK + `
vec3 fx(vec2 uv){ vec2 p = asp(uv); float N = 8. + floor(uDensity * 40.); vec3 c = vec3(0); float bo = uSpeed * uSpeed; float k = ss(0., .1, uBeat) * exp(-uBeat * 2.5) * bo * 1.6;   /* Bounce: down = no beat at all, up = the lines jump with the music – soft attack, no hard hop */
  float tt = uTime * .25;                                                         /* calm drift on the clock, not on the BPM */
  vec2 ctr0 = vec2(A * .5, .5); float ring = abs(length(p - ctr0) - .3) ; c += ink() * exp(-ring * 60.) * uFlow * (.4 + .8 * k);   /* a glowing ring behind */
  for(int j = 0; j < 48; j++){ if(float(j) >= N) break; float fj = float(j);
    float base = .9 - fj / N * .8;                                                  /* back (top) to front (bottom) */
    float mid = exp(-pow((p.x - A * .5) / max(.35, A * .12), 2.));                          /* the peaks gather in the middle */
    float n = fbm(vec2(p.x * 6., fj * 1.7 + tt)); float sway = 1. + .25 * sin(uTime * .6 - fj * .35);   /* a slow wave rolls up through the lines */
    float hgt = (.03 + uSize * .35) * mid * n * n * (.75 + .9 * k) * sway;
    for(int i = 0; i < 10; i++){ if(i >= uTN) break; hgt += uT[i].z * .12 * exp(-pow((p.x - tp(i).x) * 8., 2.)) * exp(-abs(base - uT[i].y) * 8.) * (1. + k * .5); }
    float y = base + hgt;
    c *= step(y, p.y);                                                              /* each line hides what is behind it */
    c += ink() * exp(-abs(p.y - y) * 900.) * (.5 + .5 * mid); }
  return c * 1.2; }` },

  { id: 'd_machine', name: 'Machine', cat: 'techno', selfrun: true, knobs: { size: 'Edge', flow: 'Glow', density: 'Lanes' }, src: DK + `
vec3 fx(vec2 uv){ vec2 p = asp(uv); float L = 3. + floor(uDensity * 9.); float lane = floor(uv.y * L); float fy = fract(uv.y * L);
  float bt = uBeatCount + uBeat; float step_ = floor(bt) + ss(0., .25, fract(bt));   /* moves in mechanical jumps on the beat */
  float dir = mod(lane, 2.) < 1. ? 1. : -1.; float sp = .15 + h11(lane) * .35;
  float x = p.x * (2. + h11(lane * 3.) * 3.) + dir * step_ * sp;
  float cell = floor(x); float fx_ = fract(x); float wid = .35 + .6 * h11(cell + lane * 17.);
  float panel = step(fx_, wid) * step(.12, fy) * step(fy, .88);
  float ew = .01 + uSize * .05; float edge = panel * (1. - step(ew, fx_) * step(fx_, wid - ew) * step(.12 + ew * 3., fy) * step(fy, .88 - ew * 3.));
  float lit = step(.8, h21(vec2(cell, lane + floor(bt / 4.)))) * panel;          /* a few panels glow */
  float near = 0.; for(int i = 0; i < 10; i++){ if(i >= uTN) break; near = max(near, exp(-length(p - tp(i)) * 4.) * uT[i].z); }
  return ink() * (edge * (.5 + .5 * kick(3.)) + lit * uFlow * .5 * (.6 + .4 * kick(2.)) + panel * near * .8); }` },

  { id: 'd_eye', name: 'Eye', cat: 'techno', selfrun: true, knobs: { size: 'Size', flow: 'Rays', density: 'Iris' }, src: DK + `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec2 o = vec2(A * .5, .5); float s = .25 + uSize * .5; vec2 q0 = (p - o) / s; float k = kick(4.);
  vec2 look = vec2(sin(T * .4), sin(T * .27) * .5) * .25;                          /* the iris wanders… */
  for(int i = 0; i < 10; i++){ if(i >= uTN) break; look = mix(look, clamp((tp(i) - o) / s, -.4, .4), uT[i].z); }   /* …or watches your finger */
  float lid = abs(q0.y) - .55 * (1. - pow(abs(q0.x), 2.));                         /* almond outline */
  float outline = exp(-abs(lid) * 80.) * step(abs(q0.x), 1.);
  float inside = step(lid, 0.) * step(abs(q0.x), 1.);
  vec2 iq = q0 - look; float r = length(iq); float pupil = .12 + .1 * k;          /* the pupil opens on the kick */
  float N = 2. + floor(uDensity * 8.); float rings = exp(-abs(fract(r * N * 2.2) - .5) * 14.) * step(r, .45) * step(pupil, r);
  float rim = exp(-abs(r - .45) * 60.) + exp(-abs(r - pupil) * 80.);
  float a = atan(iq.y, iq.x); float rays = pow(abs(sin(a * 12. + T * .5)), 20.) * step(.45, r) * exp(-(r - .45) * 2.5) * uFlow * (.4 + k);   /* light pouring out */
  return ink() * (outline + (rings * .5 + rim) * inside + rays * (1. - inside * .8)) * 1.1; }` },

  { id: 'd_squares', name: 'Squares', cat: 'techno', selfrun: true, knobs: { size: 'Size', flow: 'Fill', speed: 'Rate', density: 'Count' },
    steps: { speed: [[.2, '16 beats'], [.4, '8 beats'], [.6, '4 beats'], [.8, '2 beats'], [1.01, '1 beat']] }, src: DK + `
float sq(vec2 p, vec2 o, float sz){ vec2 d = abs(p - o); float m = max(d.x, d.y); float w = .004 + sz * .02;
  return exp(-abs(m - sz) / w) + step(m, sz) * uFlow * .8; }                         /* Fill: edges only … filled */
vec3 fx(vec2 uv){ vec2 p = asp(uv); float N = 2. + floor(uDensity * 8.); vec3 c = vec3(0); float bt = uBeatCount + uBeat;
  float P = uSpeed < .2 ? 16. : uSpeed < .4 ? 8. : uSpeed < .6 ? 4. : uSpeed < .8 ? 2. : 1.;   /* Rate: one in-and-out every 1 … 16 beats */
  float big = .08 + uSize * .4; float v = 0.; float at = anyTouch();
  for(int j = 0; j < 10; j++){ if(float(j) >= N) break; float fj = float(j);
    vec2 o = vec2((.15 + .7 * h11(fj * 3.1)) * A, .2 + .6 * h11(fj * 7.7));
    float sz = big * (.25 + .75 * (.5 - .5 * cos((bt / P + h11(fj * 5.3)) * TAU)));  /* grows and shrinks, each a little out of step */
    v = max(v, sq(p, o, sz) * (1. - at * .6)); }
  for(int i = 0; i < 10; i++){ if(i >= uTN) break; float am = uT[i].z; if(am < .01) continue;   /* each finger: its own square, right where you touch */
    float t0 = floor((bt - uT[i].w * uBpm / 60.) * 4. + .5) / 4.;
    float sz = big * (.25 + .75 * (.5 - .5 * cos((bt - t0) / P * TAU))); v = max(v, sq(p, tp(i), sz) * am); }
  return ink() * v * (.6 + .4 * kick(3.)); }` },

  // ───────────── LASER (thin scanner-style lines on black; runs by itself, fingers take over) ─────────────
  { id: 'l_sweep', name: 'Scanner Sweep', cat: 'laser', selfrun: true, knobs: { size: 'Thickness', flow: 'Angle', density: 'Lines' }, src: LZ + `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float M = 1. + floor(uDensity * 7.); float w = lw();
  float ang = (uFlow - .5) * PI + sin(beats() * PI / 8.) * .3 * uFlow;            // direction, slowly rocking with the music
  vec2 n = vec2(cos(ang), sin(ang)); float span = abs(n.x) * A + abs(n.y);
  for(int i = 0; i < 8; i++){ if(float(i) >= M) break; float fi = float(i);
    float ph = fract(beats() / 4. + fi / M);                                        // one pass per bar, lines offset from each other
    float pos = (ph - .5) * span * 1.15; float d = dot(p - vec2(A * .5, .5), n) - pos;
    c += pal(.6 + .4 * fi / M) * (beam(d, w) + trail(d) * .5) * (.8 + .4 * kick(4.)); }
  // fingers: a sweep line locks onto each finger and pivots around it
  ${LOOP_L}
    vec2 m = vec2(cos(ang + T * .8 + float(i)), sin(ang + T * .8 + float(i))); float d = dot(p - q, m);
    c += pal(1.) * beam(d, w * 1.3) * am * 1.4; }
  return c; }` },

  { id: 'l_target_c', name: 'Target Pulse ●', cat: 'laser', selfrun: true, knobs: { size: 'Thickness', speed: 'Growth', density: 'Pulses', off: ['flow'] }, src: LZ + TARGET('length(d)') },
  { id: 'l_target_s', name: 'Target Pulse ■', cat: 'laser', selfrun: true, knobs: { size: 'Thickness', flow: 'Turn', speed: 'Growth', density: 'Pulses' }, src: LZ + TARGET('max(abs(d.x), abs(d.y))') },
  { id: 'l_target_t', name: 'Target Pulse ▲', cat: 'laser', selfrun: true, knobs: { size: 'Thickness', flow: 'Turn', speed: 'Growth', density: 'Pulses' }, src: LZ + TARGET('polyR(d, 3.) * 1.6') },

  { id: 'l_burst', name: 'Laser Burst', cat: 'laser', selfrun: true, knobs: { size: 'Length', flow: 'Rotation', density: 'Rays' }, src: LZ + `
vec3 burst(vec2 p, vec2 o, float N, float w, float spin, float len){ vec2 d = p - o; float r = length(d); float a = atan(d.y, d.x) + spin;
  float s = TAU / N; float k = floor(a / s + .5); float da = a - k * s; float dist = abs(sin(da)) * r;
  float on = step(.35, h11(k + uBeatCount * 7.));                                  // some rays drop out, new set every beat
  float fadeOut = ss(len, len * .4, r) * ss(0., .04, r);
  return pal(.4 + .6 * h11(k)) * beam(dist, w) * fadeOut * mix(1., on, .5); }
vec3 fx(vec2 uv){ vec2 p = asp(uv); float N = 4. + floor(uDensity * 28.); float w = lw();
  float spin = FT * 2.; float len = (.3 + uSize * 1.5) * (.7 + .5 * kick(4.));
  float strobe = mix(1., step(.5, fract(uBeat * 4.)), step(.85, uFlow));             // top of Rotation = strobe on 16ths
  vec3 c = burst(p, vec2(A * .5, .5), N, w, spin, len) * (1. - anyTouch() * .8);
  ${LOOP_L} c += burst(p, q, N, w * 1.2, spin + ag, len * (1. + min(ag, 2.) * .4)) * am * 1.3; }
  return c * strobe; }` },

  { id: 'l_spiral', name: 'Tunnel Spiral', cat: 'laser', selfrun: true, knobs: { size: 'Thickness', flow: 'Direction', density: 'Arms' }, src: LZ + `
vec3 fx(vec2 uv){ vec2 p = asp(uv) - ctr(); float r = length(p); float a = atan(p.y, p.x); float w = lw();
  float arms = 1. + floor(uDensity * 7.); float dir = uFlow < .5 ? -1. : 1.; float sp = abs(uFlow - .5) * 2.;
  float z = log(max(r, 1e-3)) * 3.;                                                  // log-polar: depth illusion
  float v = a * arms / TAU + z - dir * beats() * (.25 + sp) * (1. + anyTouch());   // holding a finger pushes you faster
  float d = (fract(v) - .5) / (arms / TAU * 1. + 3.) * r * 2.;                       // distance to nearest arm, in screen units
  float ring = fract(z * .5 - dir * beats() * .5); float rd = (ring - .5) * r * .6;
  vec3 c = pal(fract(v * .1) * .5 + .5) * beam(d, w) + pal(1.) * beam(rd, w) * .5 * kick(3.);
  return c * ss(.01, .12, r); }` },

  { id: 'l_wave', name: 'Waveform Runner', cat: 'laser', selfrun: true, knobs: { size: 'Amplitude', flow: 'Waveform', density: 'Frequency' }, src: LZ + `
float wf(float x){ float s = sin(x); float tr = asin(s) / (PI * .5); float sq = clamp(s * 6., -1., 1.);   // sine → triangle → square
  return uFlow < .5 ? mix(s, tr, uFlow * 2.) : mix(tr, sq, uFlow * 2. - 1.); }
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float w = lw(); float f = 2. + uDensity * 14.;
  float amp = (.05 + uSize * .4) * (.7 + .5 * kick(3.)); float yc = .5;
  ${LOOP_L} amp = max(amp, abs(uT[i].y - .5) * 1.2 * am); yc = mix(yc, uT[i].y, am * .5); }   // finger height = amplitude
  float head = fract(beats() / 4.) * A * 1.3 - .15 * A;                              // the wave runs across once per bar...
  for(int k = 0; k < 3; k++){ float fk = float(k);
    float x = p.x; float y = yc + wf(x / A * f * TAU / 2. - beats() * PI * (1. + fk * .5)) * amp * (1. - fk * .3);
    float dy = (p.y - y) / sqrt(1. + pow(amp * f * PI / A, 2.) * .5);
    float behind = head - x; float fade = behind < 0. ? exp(behind * 30.) : exp(-behind * (2. + (1. - uSize) * 3.));   // ...and fades out behind itself
    c += pal(.5 + .25 * fk) * beam(dy, w) * mix(fade, 1., .35) * (1. - fk * .35) * 1.6; }
  return c; }` },

  // BlingBling: a grid of shapes that zoom from full size to nothing; each cell can start on its own beat
  { id: 'l_bling_c', name: 'BlingBling ●', cat: 'laser', selfrun: true, knobs: { size: 'Stroke', flow: 'Cell phase', density: 'Repeat' }, src: LZ + BLING('length(d)') },
  { id: 'l_bling_s', name: 'BlingBling ■', cat: 'laser', selfrun: true, knobs: { size: 'Stroke', flow: 'Cell phase', density: 'Repeat' }, src: LZ + BLING('max(abs(d.x), abs(d.y))', false, '1.', 'true') },
  { id: 'l_bling_t', name: 'BlingBling ▲', cat: 'laser', selfrun: true, knobs: { size: 'Stroke', flow: 'Cell phase', density: 'Repeat' }, src: LZ + BLING('polyR(d, 3.) * 1.6', false, '1.25') },
  { id: 'l_bling_h', name: 'BlingBling ⬢', cat: 'laser', selfrun: true, knobs: { size: 'Stroke', flow: 'Cell phase', density: 'Repeat' }, src: LZ + BLING('polyR(d, 6.) * 1.08', false, '1.07') },
  { id: 'l_bling_x', name: 'BlingBling Random', cat: 'laser', selfrun: true, knobs: { size: 'Stroke', flow: 'Cell phase', density: 'Repeat' }, src: LZ + BLING(
    'shp < 1. ? length(d) : shp < 2. ? max(abs(d.x), abs(d.y)) : shp < 3. ? polyR(d, 3.) * 1.6 : polyR(d, 6.) * 1.08', true, '(shp < 2. ? 1. : shp < 3. ? 1.25 : 1.07)', 'shp > .5 && shp < 1.5') },

  // ───────────── ODEOLOGY (the owl logo as laser lines) ─────────────
  // Owls where you touch: one owl per finger
  { id: 'o_tap', name: 'Owl tap', cat: 'owl', knobs: { size: 'Thickness', flow: 'Beat pulse', density: 'Size' }, src: OWLH + `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float w = lw();
  ${LOOP_L} float s = (.15 + uDensity * .55) * (1. + uFlow * .35 * kick(4.)) * (.6 + .4 * ss(0., .25, ag));   // pops up, then pumps on the beat
    c += pal(.55 + .45 * h11(float(i) * 3.7)) * beam(owlD((p - q) / s), w / s) * am; }
  return c; }` },

  { id: 'o_grow', name: 'Owl grow', cat: 'owl', knobs: { size: 'Thickness', flow: 'Speed', density: 'Start size' }, src: OWLH + `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float w = lw();
  ${LOOP_L} float s = (.05 + uDensity * .3) + ag * (.03 + uFlow * .3);          // starts small and keeps growing slowly
    c += pal(.55 + .45 * h11(float(i) * 3.7)) * beam(owlD((p - q) / s), w / s) * am * (.8 + .4 * kick(4.)); }
  return c; }` },

  { id: 'o_shrink', name: 'Owl shrink', cat: 'owl', knobs: { size: 'Thickness', flow: 'Speed', density: 'Start size' }, src: OWLH + `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float w = lw();
  ${LOOP_L} float s0 = .3 + uDensity * .9; float s = s0 * exp(-ag * (.1 + uFlow * 1.2));   // lands big, slowly sinks to nothing
    if(s < .01) continue; c += pal(.4 + .6 * s / s0) * beam(owlD((p - q) / s), w / max(s, .05)) * am * ss(.01, .06, s) * (.8 + .4 * kick(4.)); }
  return c; }` },

  { id: 'o_ripple', name: 'Owl ripple', cat: 'owl', knobs: { size: 'Thickness', flow: 'Turn', speed: 'Growth', density: 'Count' }, src: OWLH + `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float w = lw(); float N = 2. + floor(uDensity * 5.);
  ${LOOP_L} for(int k = 0; k < 7; k++){ if(float(k) >= N) break; float age = (gPh() + float(k)) / N;   // a new owl leaves your finger at the Vækst rate
      float s = .08 + age * 1.2; vec2 d = (p - q) * rot(uFR * 2. + (uFlow - .5) * age) / s;
      c += pal(1. - age * .8) * beam(owlD(d), w / s) * (1. - age) * (k == 0 ? 1. + gKick(6.) : 1.) * am; } }
  return c; }` },

  { id: 'o_trace', name: 'Owl draw', cat: 'owl', selfrun: true, knobs: { size: 'Thickness', flow: 'Tempo', density: 'Size' }, src: OWLM(`
vec3 look(vec2 p, vec2 o, float s, float k, float age){ vec2 q = (p - o) / s; q.x = -abs(q.x); float w = lw() / s;
  float len = uFlow < .33 ? 16. : uFlow < .66 ? 8. : 4.;                       // draws over 4, 2 or 1 bar
  float ph = age < 0. ? fract(beats() / len) : fract(age * uBpm / 60. / len);  // a finger starts its own drawing the moment it lands
  float prog = min(ph * 1.35, 1.) * float(OWLN); float hold = ss(.74, .76, ph); vec3 c = vec3(0);
  for(int j = 0; j < OWLN; j++){ float f = clamp(prog - float(j), 0., 1.); if(f <= 0.) break;
    vec2 a = OWL[j].xy, b = mix(a, OWL[j].zw, f); float d = sdSeg(q, a, b);
    c += pal(.55 + .45 * float(j) / float(OWLN)) * beam(d, w) * (1. + hold * kick(4.) * 1.5);
    if(f < 1.) c += pal(1.) * exp(-length(q - b) * 40.) * 1.5; }               // the bright laser "pen"
  return c * (1. - ss(.92, 1., ph)); }`) },

  { id: 'o_pulse', name: 'Owl pulse', cat: 'owl', selfrun: true, knobs: { size: 'Thickness', flow: 'Turn', speed: 'Growth', density: 'Size' }, src: OWLM(`
vec3 look(vec2 p, vec2 o, float s, float k, float age){ vec2 p0 = (p - o) / s; float w = lw() / s; vec3 c = pal(.9) * beam(owlD(p0), w) * (1. + gKick(5.));   // flashes with each new echo, so Vækst slows the whole pulse
  for(int j = 0; j < 4; j++){ float ag = (gPh() + float(j)) / 4.;             // an echo leaves at the Vækst rate and grows past the edges
    vec2 q = p0 * rot(uFR * 2. + (uFlow - .5) * ag) / (1. + ag * 4.);
    c += pal(1. - ag * .8) * beam(owlD(q), w / (1. + ag * 4.)) * (1. - ag) * .8; }
  return c; }`) },

  { id: 'o_explode', name: 'Owl explode', cat: 'owl', selfrun: true, knobs: { size: 'Thickness', flow: 'Burst', density: 'Size' }, src: OWLM(`
vec3 look(vec2 p, vec2 o, float s, float k, float age){ vec2 p0 = (p - o) / s; float w = lw() / s; vec3 c = vec3(0);
  float bar = mod(uBeatCount, 4.); float blow = (uFlow * .6 + .1) * (bar > 2.5 ? 1. - ss(0., 1., uBeat) : kick(2.5));   // beat 4 drifts apart and snaps back
  if(age >= 0.) blow = max(blow, exp(-age * 2.) * .8);                          // a new owl bursts out of your finger and assembles
  for(int side = 0; side < 2; side++){ float sx = side == 0 ? 1. : -1.; vec2 pp = vec2(p0.x * sx, p0.y);
    for(int j = 0; j < OWLN; j++){ vec2 a = OWL[j].xy, b = OWL[j].zw; vec2 m = (a + b) * .5; vec2 dir = normalize(m + vec2(-.001, .0001));
      float r = (h11(float(j) + float(side) * 31. + k * 7.) - .5) * blow * 3.; vec2 off = dir * blow * (.4 + h11(float(j) + k) * .6);
      vec2 q = (pp - m - off) * rot(r) + m; c += pal(.5 + .5 * h11(float(j))) * beam(sdSeg(q, a, b), w); } }
  return c * .8; }`) },

  // On the LED wall (picture 20:3) the cells follow the 13 module columns instead of an even grid, so no owl is cut by a gap.
  // Repeat then steps: big owl on the middle three + one per module · one per module · 3 rows · 6 rows · 9 rows
  { id: 'o_grid', name: 'Owl grid', cat: 'owl', selfrun: true, knobs: { size: 'Stroke', flow: 'Cell phase', density: 'Repeat' }, src: OWLH + `
float modX(float i){ return i < 3.5 ? .025 + .1 * i : i < 8.5 ? .4 + .05 * (i - 4.) : .675 + .1 * (i - 9.); }   // a module's centre (as wallX in LPCommon.h)
vec3 fx(vec2 uv){ float st = floor(uFlow * 4. + .5), idx, px; vec2 l, cc; float fit = .95;
  if(abs(A - 20. / 3.) < .05){ float lv = floor(uDensity * 4. + .5), m = max(1., lv - 1.), k = 0., e = 9.; fit = .86;
    for(int q = 0; q < 13; q++){ float t = abs(uv.x - modX(float(q))); if(t < e){ e = t; k = float(q); } }
    if(lv < .5 && abs(uv.x - .5) < .075){ l = vec2((uv.x - .5) * A, uv.y - .5); cc = vec2(.5); idx = 6.; px = uRes.y; }
    else { if(e > .025) return vec3(0);
      vec2 g = vec2((uv.x - modX(k)) * 20. + .5, uv.y * 3.) * m, gi = floor(g); if(lv < 1.5 && gi.y != 1.) return vec3(0);
      l = fract(g) - .5; cc = vec2(modX(k) + ((gi.x + .5) / m - .5) / 20., (gi.y + .5) / (3. * m)); px = uRes.y / (3. * m);
      idx = lv < 1.5 ? k : k * m + gi.x + (3. * m - 1. - gi.y) * 13. * m; } }
  else { float n = 1. + floor(uDensity * 4. + .5), nx = max(1., floor(n * A + .5)); vec2 g = uv * vec2(nx, n), gi = floor(g);
    idx = gi.x + (n - 1. - gi.y) * nx; l = (fract(g) - .5) * vec2(A * n / nx, 1.); cc = (gi + .5) / vec2(nx, n); px = 1e4; }
  float lt = fract((beats() - idx * st) / 8.), sz = 1. - lt;   // zoom 1 → 0, own beat per cell
  vec2 d = l / max(sz * fit, .02); float w = max(.006 + uSize * .03, .6 / px) / max(sz, .05);
  float boost = 0.; for(int i = 0; i < 10; i++){ if(i >= uTN) break; boost = max(boost, exp(-length(asp(cc) - tp(i)) * 5.) * uT[i].z); }
  return pal(.3 + .7 * sz + boost * .3) * beam(owlD(d), w) * (.7 + .3 * kick(4.) + boost) * ss(0., .05, sz); }` },

  { id: 'o_scan', name: 'Owl scan', cat: 'owl', selfrun: true, knobs: { size: 'Thickness', flow: 'Speed', density: 'Size' }, src: OWLM(`
vec3 look(vec2 p, vec2 o, float s, float k, float age){ vec2 q = (p - o) / s; float w = lw() / s; float d = owlD(q);
  float sp = uFlow < .5 ? 4. : 2.; float y = .55 - fract((beats() + k * .5) / sp) * 1.1;   // a scan line runs down the owl
  float near = exp(-abs(q.y - y) * 14.); float lit = beam(d, w);
  vec3 c = pal(.8) * lit * (.12 + near * 1.6) + pal(1.) * beam(q.y - y, w * .6) * ss(.75, .6, abs(q.x)) * .5;
  c += pal(.6) * lit * kick(6.) * step(3.5, mod(uBeatCount, 4.) + 1.);          // full flash on every 4th beat
  return c; }`) },

  { id: 'o_glitch', name: 'Owl glitch', cat: 'owl', selfrun: true, knobs: { size: 'Thickness', flow: 'Chaos', density: 'Size' }, src: OWLM(`
vec3 look(vec2 p, vec2 o, float s, float k, float age){ float w = lw() / s; float t = uBeatCount + floor(uBeat * 4.);
  float r = floor(p.y * 18.); float hit = step(1. - uFlow * .7, h21(vec2(r, t + k)));   // some slices jump sideways
  p.x += (h21(vec2(t + k, r)) - .5) * .25 * hit * s;
  float sp = (.004 + uFlow * .03) * (kick(3.) + hit);                             // RGB split
  float dr = owlD((p + vec2(sp, 0) - o) / s), dg = owlD((p - o) / s), db = owlD((p - vec2(sp, 0) - o) / s);
  vec3 base = pal(.8); return vec3(base.r * beam(dr, w), base.g * beam(dg, w), base.b * beam(db, w)) * 1.2 + pal(1.) * beam(dg, w) * .3; }`) },

  // ───────────── GRID (cells for mapping lamps) ─────────────
  { id: 'g_chase', name: 'Grid Chase', cat: 'grid', selfrun: true, knobs: { size: 'Columns', heat: 'Rows', density: 'Amount', flow: 'Phase', speed: 'Fade' }, src: GRID('gi.x / nx', 'nx', false) },
  { id: 'g_snake', name: 'Grid Snake', cat: 'grid', selfrun: true, knobs: { size: 'Columns', heat: 'Rows', density: 'Amount', flow: 'Phase', speed: 'Fade' }, src: GRID('(gy * nx + (mod(gy, 2.) < .5 ? gi.x : nx - 1. - gi.x)) / (nx * ny)', 'nx * ny', false) },
  { id: 'g_wave', name: 'Grid Wave', cat: 'grid', selfrun: true, knobs: { size: 'Columns', heat: 'Rows', density: 'Amount', flow: 'Phase', speed: 'Fade' }, src: GRID('(gi.x + gy) / (nx + ny - 1.)', 'nx + ny - 1.', false) },
  { id: 'g_rings', name: 'Grid Rings', cat: 'grid', selfrun: true, knobs: { size: 'Columns', heat: 'Rows', density: 'Amount', flow: 'Phase', speed: 'Fade' }, src: GRID('floor(max(abs(gi.x + .5 - nx * .5), abs(gi.y + .5 - ny * .5))) / ceil(max(nx, ny) * .5)', 'ceil(max(nx, ny) * .5)', false) },
  { id: 'g_random', name: 'Grid Random', cat: 'grid', selfrun: true, knobs: { size: 'Columns', heat: 'Rows', density: 'Amount', flow: 'Phase', speed: 'Fade' }, src: GRID('h21(gi + cyc * 7.3)', 'nx * ny', true) },

  // Sunstrip: a wall of warm halogen bars – each lamp a glowing filament with a soft amber halo; dimmer lamps go redder like real halogen
  { id: 'g_sunstrip', name: 'Sunstrip', cat: 'grid', selfrun: true, knobs: { size: 'Lamps across', heat: 'Rows', density: 'Glow', flow: 'Phase', speed: 'Rate' },
    steps: { flow: [[.04, 'In sync'], [.5, 'Wave'], [.8, 'Rolling'], [1.01, 'Chaos']] }, src: `
vec3 fx(vec2 uv){
  float nx = floor(4. + uSize * 28.), ny = floor(1. + uHeat * 11.);   /* 4–32 lamps across, 1–12 rows */
  vec2 g = vec2(uv.x * nx, uv.y * ny); vec2 id = floor(g), q = fract(g) - .5;
  float cw = A / nx, ch = 1. / ny; q *= vec2(cw, ch) / min(cw, ch);   /* round lamps whatever the cell shape */
  /* Phase: 0 = all together, then a wave across the bars, then rolling, then each lamp on its own */
  float wave = (id.x / nx + id.y / max(ny, 1.) * .35), rnd = h21(id + 3.7);
  float off = mix(wave * TAU * uFlow * 2., rnd * TAU, ss(.75, 1., uFlow));
  float s = .5 + .5 * sin(T * 1.6 - off);
  float lv = pow(s, 1.7);   /* halogen: slow to glow, lingers when dimming */
  /* fingers wake the lamps near them */
  vec3 n = nearest(asp(uv)); lv = clamp(lv + anyTouch() * exp(-n.x * n.x * 18.) * .8, 0., 1.);
  float r = length(q);
  float fil = exp(-(q.x * q.x * 60. + q.y * q.y * 900.));                       /* the coil */
  float bulb = exp(-r * r * (9. - uDensity * 7.));                                /* the glass glow */
  float refl = ss(.43, .38, r) * ss(.2, .36, r) * .12;                            /* the lit reflector dish */
  vec3 hot = vec3(1., .82, .55), warm = vec3(1., .42, .08), ember = vec3(.75, .1, .0);
  vec3 tone = mix(ember, mix(warm, hot, ss(.55, 1., lv)), ss(.0, .5, lv));
  return tone * (fil * 1.6 * lv + bulb * .9 * lv * lv + refl * lv) * 1.25; }` },

  // ───────────── TWO-SHOT (hold builds, release fires) ─────────────
  { id: 'nova', name: 'Nova', cat: 'twoshot', twoshot: true, knobs: { size: 'Size', flow: 'Rays', density: 'Sparks' }, src: TS + `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0);
  for(int i = 0; i < 10; i++){ if(i >= uTN) break; if(!tsActive(i)) continue; vec2 q = tp(i); vec2 d = p - q; float r = length(d); float a = atan(d.y, d.x);
    float charge = clamp(uR[i].y / 2., 0., 1.);                       // builds over 2 s of holding
    float R = .05 + uSize * .5;
    if(uR[i].x < 0.){                                                  // HOLD: a core that tightens and burns hotter, rays pulled inward
      float core = exp(-r * r / pow(.02 + (1. - charge) * .06, 2.));
      float rays = pow(abs(cos(a * (6. + floor(uFlow * 14.)) + uTime * 2.)), 30.) * exp(-r * (6. - charge * 3.)) * charge;
      float ring = exp(-abs(r - R * (1. - charge * .8)) * 60.) * .6;
      c += pal(.5 + .5 * charge) * (core * (1. + charge * 2.) + rays + ring); }
    else {                                                             // RELEASE: shock shell flies out, sparks scatter, then fades
      float t = uR[i].x; float pw = .4 + .6 * charge; float shell = R * 2. * pw * (1. - exp(-t * 3.)) * 2.;
      float fade = exp(-t * 2.2);
      float sh = exp(-abs(r - shell) * (40. - uSize * 25.)) * fade * pw * 2.;
      float N = 20. + floor(uDensity * 80.); float sec = floor((a + PI) / TAU * N);
      float sp = step(.5, h11(sec + float(i) * 7.)) * exp(-abs(r - shell * (.6 + .5 * h11(sec))) * 90.) * fade;
      float flash = exp(-t * 10.) * exp(-r * 3.) * pw;
      c += pal(1. - t * .4) * (sh + sp * 1.5) + pal(1.) * flash * 2.; } }
  return c; }` },

  { id: 'riser', name: 'Lift', cat: 'twoshot', twoshot: true, knobs: { size: 'Width', flow: 'Flicker', density: 'Columns' }, src: TS + `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float N = 4. + floor(uDensity * 28.);
  for(int i = 0; i < 10; i++){ if(i >= uTN) break; if(!tsActive(i)) continue; vec2 q = tp(i);
    float charge = clamp(uR[i].y / 3., 0., 1.); float w = .1 + uSize * .9;
    float dx = abs(p.x - q.x); float zone = ss(w, w * .3, dx);
    float col = floor(p.x * N); float jit = .8 + .2 * h11(col + floor(uTime * 20.) * uFlow);
    if(uR[i].x < 0.){                                                  // HOLD: columns climb from the floor as long as you hold
      float h = charge * (.6 + .4 * h11(col)) * jit; float top = ss(h, h - .02, uv.y);
      float lane = step(.15, fract(p.x * N)); float tip = exp(-abs(uv.y - h) * 60.);
      c += pal(uv.y * .8 + .2) * (top * .6 + tip * 1.5) * lane * zone; }
    else {                                                             // RELEASE: the drop – full flash, then sparks rain down
      float t = uR[i].x; float flash = exp(-t * 6.) * (.4 + .6 * charge);
      float fall = fract(h11(col) + t * (.8 + h11(col + 3.)) );
      float spark = exp(-abs(uv.y - (1. - fall * 1.4)) * 50.) * step(.5, h11(col + 9.)) * exp(-t * 1.6) * step(.15, fract(p.x * N));
      c += pal(1.) * flash * zone * 2.2 + pal(.9) * spark * zone * (1.2 + charge) * 1.6; } }
  return c; }` },

  { id: 'storm', name: 'Thunderclap', cat: 'twoshot', twoshot: true, knobs: { size: 'Thickness', flow: 'Branching', density: 'Sparks' }, src: TS + `
float bolt(vec2 p, vec2 a, vec2 b, float seed, float w){ vec2 ab = b - a; float L = length(ab); vec2 n = vec2(-ab.y, ab.x) / max(L, 1e-4);
  float hr = dot(p - a, ab) / max(L * L, 1e-5); float h = clamp(hr, 0., 1.);
  float off = (fbm(vec2(h * 8., seed)) - .5) * L * .35 * sin(h * PI) + (noise(vec2(h * 40., seed)) - .5) * L * .04;
  float d = abs(dot(p - a, n) - off) + max(0., abs(hr - .5) - .5) * L;   // distance to the segment, not the endless line
  float g = w / (d + w); return (g * g * 2. + exp(-d / (w * 8.)) * .25) * ss(.02, 0., max(0., abs(hr - .5) - .5)); }
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0);
  for(int i = 0; i < 10; i++){ if(i >= uTN) break; if(!tsActive(i)) continue; vec2 q = tp(i); float r = length(p - q);
    float charge = clamp(uR[i].y / 1.5, 0., 1.); float w = .002 + uSize * .01;
    if(uR[i].x < 0.){                                                  // HOLD: crackling arcs around the finger, more as it charges
      float t = floor(uTime * 18.); float arcs = 0.;
      for(int k = 0; k < 6; k++){ if(float(k) >= 1. + charge * (2. + uDensity * 3.)) break; float a = h11(t + float(k) * 3.1) * TAU;
        vec2 e = q + vec2(cos(a), sin(a)) * (.05 + charge * .15 + uSize * .1); arcs += bolt(p, q, e, t + float(k) * 5., w * .7); }
      c += pal(.8) * arcs * .6 + pal(1.) * exp(-r * 25.) * (.5 + charge); }
    else {                                                             // RELEASE: a strike from the top down to where you let go, plus flash
      float t = uR[i].x; float seed = floor(uR[i].y * 10.) + float(i) * 13.;
      float flick = step(.35, fract(t * 9.)) * step(t, .45) + step(.45, t) ;
      float b = bolt(p, vec2(q.x + (h11(seed) - .5) * .4, 1.05), q, seed, w * 2.) * flick;
      float br = 0.; for(int k = 0; k < 3; k++){ if(float(k) >= uFlow * 3.) break; float hh = .3 + .5 * h11(seed + float(k));
        vec2 s0 = mix(vec2(q.x, 1.), q, hh); br += bolt(p, s0, s0 + vec2((h11(seed + float(k) * 2.) - .5) * .4, -.25), seed + float(k) * 9., w); }
      float fade = exp(-t * 2.5); float flash = exp(-t * 12.) * .5;
      c += (pal(1.) * (b + br * .6) * 1.6 + pal(.6) * exp(-r * 6.) * 1.2) * fade + pal(.9) * flash; } }
  return c; }` },

  { id: 'shapes', name: 'Shapes', cat: 'touch', knobs: { size: 'Size', flow: 'Rotation', density: 'Corners' }, src: TS + `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float n = 3. + floor(uDensity * 5.);
  for(int i = 0; i < 10; i++){ if(i >= uTN) break; float am = uT[i].z; if(am < .01) continue; vec2 d = (p - tp(i)) * rot(FT * 3. + float(i));
    float R = (.05 + uSize * .3) * (1. + .15 * kick(5.)); float pd = polyD(d, n);
    float edge = exp(-abs(pd - R) * 70.); float fill = ss(R, R * .7, pd) * .35; float inner = exp(-abs(pd - R * .55) * 90.) * .6;
    c += pal(.4 + .6 * float(i) / 5.) * (edge * 1.4 + fill + inner) * am; }
  return c; }` },
];

export const SIMS = [
  { id: 'fluid', name: 'Fluid', cat: 'sim' },
  { id: 'particles', name: 'Particles', cat: 'sim' },
];

export const CATS = [
  { id: 'touch', name: 'Touch' },
  { id: 'beat', name: 'Beat' },
  { id: 'pixel', name: 'Pixel' },
  { id: 'wash', name: 'Wash' },
  { id: 'media', name: 'Image' },
  { id: 'event', name: 'Event' },
  { id: 'techno', name: 'Techno' },
  { id: 'laser', name: 'Laser' },
  { id: 'owl', name: 'Odeology' },
  { id: 'grid', name: 'Grid' },
  { id: 'custom', name: 'Custom' },
  { id: 'twoshot', name: 'Two-shot' },
  { id: 'sim', name: 'Sim' },
];

// faders an effect never reads are greyed out ("—") so you can see what does something
const USES = {
  size: src => /uSize|lw\(/.test(src), density: src => /uDensity|owlS\(/.test(src), heat: src => /pal\(|uHeat/.test(src),
  flow: src => /uFlow|\bFT\b|\bF1\b|uFR/.test(src), speed: src => /uSpeed|uSP|(^|[^A-Za-z_.])T([^A-Za-z_0-9]|$)|\bFT\b|\bF1\b|gPh\(|gN\(|gKick\(/.test(src),
};
EFFECTS.forEach(e => { const kn = e.knobs || (e.knobs = {}); const off = new Set(kn.off || []);
  for(const k in USES) if(!kn[k] && !USES[k](e.src || '')) off.add(k);
  // an effect with a beat flash but no use for Speed gets Speed as 'Puls': how hard it hits on the beat (0 = none)
  if(off.has('speed') && /kick\(|gKick\(/.test(e.src || '') && !Object.values(kn).some(v => /puls/i.test(String(v)))){ off.delete('speed'); kn.speed = 'Pulse'; e.pulse = true; }
  if(off.size) kn.off = [...off]; });

// effects that join fingers up (lines between them, a shared centre) don't get Wrap's ghost fingers – a ghost would pull lines across the screen
const JOINS = /tcenter\(|uT\[j\]|tp\(j\)|ctr\(\)/;
export const NOWRAP = new Set(EFFECTS.filter(e => JOINS.test((e.src || '').replace(/vec2 ctr\(\)\{[^\n]*\n/, '').replace(/vec2 owlP[^\n]*\n/, ''))).map(e => e.id).concat(['lightning', 'magnet']));

// Growth faders step through fixed beat rates – show those instead of 0–100
EFFECTS.forEach(e => { if(e.knobs && e.knobs.speed === 'Growth' && !(e.steps && e.steps.speed)) e.steps = { ...(e.steps || {}), speed: [[.125, '4 beats'], [.375, '2 beats'], [.625, '1 beat'], [.875, '½ beat'], [1.01, '¼ beat']] }; });

// ── custom effects: packages made with Claude (or by hand), pasted or loaded in the app ──
// every helper from the banks is available to them
export const CUSTOM_HDR = DK + LZ.slice(TK.length);
export function parsePackage(text){
  let t = String(text || '').trim().replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/, '').trim();
  if(/^\s*\{/.test(t) || t.includes('"glsl"')){ const a = t.indexOf('{'), b = t.lastIndexOf('}'); const o = JSON.parse(t.slice(a, b + 1));
    if(!o.glsl || !/vec3\s+fx\s*\(/.test(o.glsl)) throw new Error('The package has no  vec3 fx(vec2 uv)  in "glsl"');
    return { name: String(o.name || 'Custom').slice(0, 28), selfrun: !!o.selfrun, knobs: o.knobs && typeof o.knobs === 'object' ? o.knobs : {}, glsl: String(o.glsl) }; }
  if(/vec3\s+fx\s*\(/.test(t)) return { name: 'Custom', selfrun: true, knobs: {}, glsl: t };   // plain GLSL also works
  throw new Error('That doesn\'t look like a Lightpad effect package');
}
export function addCustomEffect(def){
  const id = 'u_' + (def.id || (def.name || 'fx').toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 20) + '_' + Math.random().toString(36).slice(2, 6));
  const kn = {}; for(const k of ['size', 'heat', 'flow', 'speed', 'density']) if(def.knobs && typeof def.knobs[k] === 'string') kn[k] = def.knobs[k].slice(0, 14);
  const e = { id, name: def.name, cat: 'custom', selfrun: !!def.selfrun, knobs: kn, custom: true, src: CUSTOM_HDR + '\n' + def.glsl };
  const i = EFFECTS.findIndex(x => x.id === id); if(i >= 0) EFFECTS[i] = e; else EFFECTS.push(e);
  return e;
}
export function removeCustomEffect(id){ const i = EFFECTS.findIndex(x => x.id === id && x.custom); if(i >= 0) EFFECTS.splice(i, 1); }

export function allEffects(){ return [...EFFECTS, ...SIMS]; }

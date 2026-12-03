// Effect library. Each effect is a GLSL body defining  vec3 fx(vec2 uv).
// Helpers come from glsl.js: pal(t), noise, fbm, tp(i), tamt(i), tage(i), nearest(p), kick(k), T, A ...
// cat: touch | beat | pixel | wash | sim
// flash: true => intended as a two-shot "hold while touched" look (no tail)

const LOOP = (body) => `for(int i = 0; i < 10; i++){ if(i >= uTN) break; float am = uT[i].z; if(am <= .001) continue; vec2 q = tp(i); float ag = uT[i].w; ${body} }`;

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
    float ring = smoothstep(w, 0., abs(ph - .5) * 2. * (1. / sp) * sp * .25);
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
  ${LOOP(`float d = length(p - q); float s = smoothstep(r, r * (.97 - uFlow * .5), d); c += mix(pal(1.), pal(.5), d / r) * s * am;`)}
  return c; }` },

  { id: 'lightning', name: 'Lightning', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float t = floor(T * (6. + uSpeed * 20.));
  for(int i = 0; i < 10; i++){ if(i >= uTN) break; if(uT[i].z < .01) continue;
    vec2 a = tp(i); vec2 b = (i + 1 < uTN && uT[i+1].z > .01) ? tp(i + 1) : vec2(a.x + (h11(t + float(i)) - .5) * .6, 0.);
    vec2 ab = b - a; float L = length(ab); vec2 n = vec2(-ab.y, ab.x) / max(L, 1e-4);
    float h = clamp(dot(p - a, ab) / max(L * L, 1e-5), 0., 1.);
    float off = (fbm(vec2(h * 6. * (1. + uDensity * 3.), t)) - .5) * L * .5 * sin(h * PI);
    float d = abs(dot(p - a, n) - off); float w = .004 + uSize * .03;
    float core = w / (d + w); c += (pal(1. - h * .5) * core + pal(1.) * pow(core, 3.)) * uT[i].z * (h < 1. && h > 0. ? 1. : .15);
  } return c * 2.2; }` },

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
  float inside = smoothstep(R, R * .6, d);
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
  ${LOOP(`vec2 d = p - q; float a = atan(d.y, d.x) + T * .3 * (uFlow - .5) * 4.; float r = length(d);
    float ray = pow(abs(cos(a * N * .5)), 20. - uSize * 18.); c += pal(1. - r) * ray * exp(-r * (5. - uSize * 4.)) * am + pal(1.) * exp(-r * 30.) * am;`)}
  return c; }` },

  { id: 'spiral', name: 'Spiral', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float arms = floor(1. + uDensity * 7.);
  ${LOOP(`vec2 d = p - q; float a = atan(d.y, d.x); float r = length(d);
    float s = sin(a * arms + log(r + .001) * (6. + uFlow * 10.) - T * 3.); float m = smoothstep(.0, .6, s) * exp(-r * (6. - uSize * 5.));
    c += pal(fract(r * 2. - T * .2)) * m * am;`)}
  return c; }` },

  { id: 'tunnel', name: 'Tunnel', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv) - tcenter(); float r = length(p); float a = atan(p.y, p.x);
  float z = 1. / (r + .05); float rings = fract(z * (.2 + uDensity * .6) + T * .8);
  float segs = step(.5, fract(a / TAU * floor(4. + uDensity * 16.) + T * .1 * (uFlow - .5)));
  float m = smoothstep(.0, .15, rings) * smoothstep(.5, .3, rings);
  return pal(rings) * mix(m, m * segs, uFlow) * smoothstep(0., .1 + uSize * .3, r) * (1.2 - r) * anyTouch(); }` },

  { id: 'magnet', name: 'Magnet', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); float pot = 0.;
  for(int i = 0; i < 10; i++){ if(i >= uTN) break; if(uT[i].z < .01) continue; float s = mod(float(i), 2.) < .5 ? 1. : -1.;
    vec2 d = p - tp(i); pot += s * atan(d.y, d.x) * uT[i].z; }
  float lines = abs(sin(pot * (2. + uDensity * 8.) + T * (uFlow - .5) * 6.));
  float m = pow(1. - lines, 6. - uSize * 5.);
  vec3 n = nearest(p); return pal(1. - n.x) * m * anyTouch() * exp(-n.x * 1.5); }` },

  { id: 'smoke', name: 'Smoke', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0);
  ${LOOP(`vec2 d = p - q; float up = max(d.y, 0.); vec2 w = vec2(d.x + (fbm(vec2(d.y * 3., T * .5) + q * 7.) - .5) * up * 1.5, d.y);
    float col = exp(-w.x * w.x / (.002 + uSize * .02 + up * up * .2 * uFlow + up * .02));
    float n = fbm(vec2(w.x * 6., d.y * 4. - T * 1.5) + float(i)); float m = col * n * smoothstep(-.05, .05, d.y) * exp(-up * (2.5 - uSize * 1.5));
    c += pal(1. - up * 1.5) * m * am * 1.8;`)}
  return c; }` },

  { id: 'fire', name: 'Fire', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); float f = 0.;
  ${LOOP(`vec2 d = p - q; float n = fbm(vec2(d.x * (5. + uDensity * 10.), d.y * 4. - T * 3.) + float(i) * 3.);
    float sh = 1. - length(vec2(d.x * (3. - uSize * 2.), max(d.y, 0.) * (1.6 - uSize) + min(d.y, 0.) * 6.)) * 2.4;
    f += max(sh + n - .55, 0.) * am;`)}
  f = clamp(f * 1.6, 0., 1.5); return pal(f * .8) * f + pal(1.) * max(f - 1., 0.); }` },

  { id: 'aurora', name: 'Aurora', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0);
  ${LOOP(`float x = p.x - q.x; float wave = sin(x * (4. + uDensity * 6.) + T) * .08 + fbm(vec2(x * 2., T * .3)) * .15;
    float dy = p.y - (q.y + wave); float cur = exp(-max(dy, 0.) * (3. - uSize * 2.)) * smoothstep(-.03, 0., dy);
    float rays = .5 + .5 * sin(x * 60. * (.3 + uDensity) + fbm(vec2(x * 4., T)) * 6.);
    c += pal(clamp(dy * 2., 0., 1.)) * cur * mix(1., rays, uFlow) * am * exp(-abs(x) * (3. - uSize * 2.));`)}
  return c; }` },

  { id: 'voronoi', name: 'Cells', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv) * (3. + uDensity * 12.); vec2 ip = floor(p), fp = fract(p); float d1 = 8., d2 = 8.; vec2 id;
  for(int y = -1; y <= 1; y++) for(int x = -1; x <= 1; x++){ vec2 g = vec2(x, y); vec2 o = h22(ip + g); o = .5 + .45 * sin(T + TAU * o);
    float d = length(g + o - fp); if(d < d1){ d2 = d1; d1 = d; id = ip + g; } else if(d < d2) d2 = d; }
  float edge = smoothstep(.0, .05 + uSize * .2, d2 - d1);
  vec3 n = nearest(asp(uv)); float lit = exp(-n.x * (6. - uSize * 4.)) * n.y;
  return pal(h21(id)) * mix(1. - edge, edge, uFlow) * lit * 1.4; }` },

  { id: 'plasma', name: 'Touch plasma', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); float v = 0.; float k = 4. + uDensity * 16.;
  ${LOOP(`v += sin(length(p - q) * k - T * 2.) * am;`)}
  v += sin(p.x * k * .5 + T) * .5;
  vec3 n = nearest(p); return pal(.5 + .5 * sin(v)) * (.3 + .7 * smoothstep(.0, 1., .5 + .5 * v)) * exp(-n.x * (3. - uSize * 2.5)) * anyTouch(); }` },

  { id: 'trail', name: 'Comet', cat: 'touch', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float r = .01 + uSize * .08;
  ${LOOP(`vec2 v = uV[i] * vec2(A, 1.); float sp = length(v); vec2 b = q - v * (.05 + uFlow * .4);
    float d = sdSeg(p, q, b); float h = clamp(dot(p - q, b - q) / max(dot(b - q, b - q), 1e-5), 0., 1.);
    c += pal(1. - h) * exp(-d * d / (r * r * (1. - h * .8))) * am * (1. - h * .5) * 1.4 + pal(1.) * exp(-length(p - q) / r * 1.5) * am * 1.5;`)}
  return c; }` },

  // ───────────── BEAT ─────────────
  { id: 'shock', name: 'Shockwave', cat: 'beat', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float R = uBeat * (.3 + uSize * 1.5);
  ${LOOP(`float d = length(p - q); float ring = exp(-abs(d - R) * (30. + uDensity * 60.)); c += pal(1. - uBeat) * ring * am * (1. - uBeat * .7);`)}
  return c * 1.3; }` },

  { id: 'kick', name: 'Kick', cat: 'beat', flash: true, src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 n = nearest(p); float k = kick(3. + uFlow * 12.);
  return pal(1. - n.x) * k * exp(-n.x * (5. - uSize * 4.5)) * n.y * 1.4; }` },

  { id: 'pulse', name: 'Pulse', cat: 'beat', src: `
vec3 fx(vec2 uv){ float k = kick(2. + uFlow * 14.); vec3 n = nearest(asp(uv)); float sp = mix(1., exp(-n.x * 3.), 1. - uSize);
  return mix(pal(.35), pal(1.), k) * (.35 + .65 * k) * sp * anyTouch(); }` },

  { id: 'chase', name: 'Chase', cat: 'beat', src: `
vec3 fx(vec2 uv){ float N = floor(2. + uDensity * 14.); float pos = fract(uBar) * N; float x = uv.x * N;
  float d = abs(fract(x - pos + .5) - .5); float b = smoothstep(.1 + uSize * .5, 0., d);
  float tailx = fract((pos - x) / N); float tail = exp(-tailx * 30. * (1. - uFlow * .9));
  vec3 n = nearest(asp(uv)); float vy = mix(1., exp(-abs(asp(uv).y - tcenter().y) * 3.), uFlow * .7);
  return pal(floor(x) / N) * max(b, tail * .6) * vy * anyTouch(); }` },

  { id: 'bounce', name: 'Bounce', cat: 'beat', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); float h = abs(sin(uBeat * PI)) * (.2 + uSize * .7);
  ${LOOP(`vec2 b = vec2(q.x, q.y - .05 + h * .0 + (1. - abs(cos(uBeat * PI))) * (.1 + uSize * .5) - (.1 + uSize * .5) * .5);
    float d = length(p - b); c += pal(1. - d * 3.) * exp(-d * (25. - uDensity * 15.)) * am * 1.5;`)}
  return c; }` },

  { id: 'wipe', name: 'Wipe', cat: 'beat', src: `
vec3 fx(vec2 uv){ float ph = fract(uBar * (uDensity > .5 ? 2. : 1.)); vec2 c = tcenter() / vec2(A, 1.);
  float a = atan(uv.y - c.y, uv.x - c.x) + PI; float s = mod(a / TAU - ph, 1.);
  float m = mix(step(s, .5), smoothstep(.5, 0., s), uFlow);
  return pal(s) * m * (.4 + uSize * .6) * anyTouch() * 1.4; }` },

  { id: 'steps', name: 'Steps', cat: 'beat', src: `
vec3 fx(vec2 uv){ float N = 4. + floor(uDensity * 4.) * 4.; float st = floor(fract(uBar) * N); float col = floor(uv.x * N);
  float on = step(abs(col - st), .5) + step(h21(vec2(col, uBeatCount)), uFlow * .4);
  float f = fract(uv.x * N); float bar = smoothstep(0., .04, f) * smoothstep(1., .96, f);
  vec3 n = nearest(asp(uv)); float k = mix(1., .4 + .6 * kick(2.), uSize);
  return pal(col / N) * min(on, 1.) * bar * k * (.6 + .4 * exp(-n.x * 2.)) * anyTouch() * 1.3; }` },

  { id: 'strobe', name: 'Strobe (safe)', cat: 'beat', flash: true, src: `
vec3 fx(vec2 uv){ float div = uDensity > .66 ? 4. : uDensity > .33 ? 2. : 1.; float ph = fract(uBeat * div);
  float on = step(ph, .08 + uSize * .3); vec3 n = nearest(asp(uv));
  return mix(pal(1.), vec3(1.), uFlow) * on * mix(1., exp(-n.x * 4.), 1. - uSize) * anyTouch(); }` },

  { id: 'eq', name: 'EQ bars', cat: 'beat', src: `
vec3 fx(vec2 uv){ float N = floor(6. + uDensity * 26.); float col = floor(uv.x * N); vec2 c = tcenter();
  float base = .25 + .75 * h21(vec2(col, uBeatCount)); float near = exp(-abs((col + .5) / N * A - c.x) * (3. - uSize * 2.5));
  float lvl = base * (.35 + .65 * kick(1.5 + uFlow * 4.)) * (.3 + .9 * near);
  float gap = step(.15, fract(uv.x * N)); float cell = step(.25, fract(uv.y * N * .6));
  return pal(uv.y / max(lvl, .01)) * step(uv.y, lvl) * gap * mix(1., cell, uFlow) * anyTouch() * 1.2; }` },

  { id: 'ping', name: 'Ping-pong', cat: 'beat', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); float b = fract(uBar * .5) * 2.; float x = b < 1. ? b : 2. - b; vec2 c = tcenter();
  vec2 pos = vec2(x * A, c.y); float d = length(p - pos); float r = .02 + uSize * .2;
  return (pal(x) * exp(-d * d / (r * r)) + pal(.2) * exp(-abs(p.y - c.y) * 40.) * .3 * uFlow) * anyTouch() * 1.5; }` },

  // ───────────── PIXEL ─────────────
  { id: 'sparkle', name: 'Sparkle', cat: 'pixel', src: `
vec3 fx(vec2 uv){ float N = 8. + uDensity * 56.; vec2 g = floor(asp(uv) * N); float r = h21(g + floor(T * (2. + uSpeed * 10.) + h21(g) * 7.));
  float tw = step(.92 - uSize * .4, r) * fract(T * 3. + h21(g) * 9.);
  vec3 n = nearest(asp(uv)); float near = mix(1., exp(-n.x * 4.), uFlow);
  return pal(h21(g + 3.)) * (1. - tw) * step(.001, tw) * near * anyTouch() * 1.5; }` },

  { id: 'rain', name: 'Rain', cat: 'pixel', src: `
vec3 fx(vec2 uv){ float N = 8. + uDensity * 48.; float col = floor(uv.x * N); float sp = .3 + h11(col) * .8;
  float y = fract(uv.y + T * sp * .5 + h11(col * 3.1)); float len = .1 + uSize * .6;
  float drop = smoothstep(len, 0., y) * step(0., y); float head = smoothstep(.03, .0, y);
  vec3 n = nearest(asp(uv)); float near = mix(1., exp(-abs(asp(uv).x - (n.y > 0. ? tcenter().x : 0.)) * 4.), uFlow);
  return (pal(1. - y / len) * drop + pal(1.) * head) * step(.15, fract(uv.x * N)) * near * anyTouch(); }` },

  { id: 'blocks', name: 'Blocks', cat: 'pixel', src: `
vec3 fx(vec2 uv){ float N = 2. + floor(uDensity * 14.); vec2 g = floor(vec2(uv.x * N * A / max(A, 1.) * (A > 1. ? A : 1.), uv.y * N));
  float t = floor(T * (1. + uSpeed * 6.)) + floor(uBeatCount * uFlow);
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
  return pal(v) * smoothstep(.3, .8, v) * (.5 + .5 * exp(-n.x * 3.)) * anyTouch() * 1.4; }` },

  { id: 'stars', name: 'Starfield', cat: 'pixel', src: `
vec3 fx(vec2 uv){ vec2 c = tcenter(); vec2 p = asp(uv) - c; vec3 col = vec3(0);
  for(int l = 0; l < 4; l++){ float z = fract(float(l) * .25 - T * .15); float sc = mix(20., .5, z) * (.5 + uDensity);
    vec2 q = p * sc; vec2 g = floor(q); vec2 o = h22(g + float(l) * 13.); float d = length(fract(q) - o);
    float sz = (.02 + uSize * .1) * z * 2.; col += pal(h21(g)) * smoothstep(sz, 0., d) * smoothstep(0., .2, z) * step(.7, h21(g + 5.)); }
  return col * anyTouch() * 2.; }` },

  { id: 'pixels', name: 'Pixel walk', cat: 'pixel', src: `
vec3 fx(vec2 uv){ float N = 6. + floor(uDensity * 26.); vec2 g = floor(asp(uv) * N); vec3 c = vec3(0);
  ${LOOP(`vec2 tg = floor(q * N); float d = abs(g.x - tg.x) + abs(g.y - tg.y); float ring = fract(T * .6 + float(i) * .3) * (4. + uSize * 12.);
    c += pal(1. - d / 12.) * (step(abs(d - ring), .5) * .9 + step(d, .5)) * am;`)}
  vec2 f = fract(asp(uv) * N); return c * step(.1, f.x) * step(.1, f.y); }` },

  // ───────────── WASH ─────────────
  { id: 'gradient', name: 'Gradient', cat: 'wash', src: `
vec3 fx(vec2 uv){ vec2 c = tcenter(); vec2 p = asp(uv) - c; float a = T * .2 * (uFlow * 2. - 1.) + (c.x / A) * PI;
  float g = dot(p, vec2(cos(a), sin(a))) * (1. + uDensity * 3.) + .5; g = mix(fract(g), .5 + .5 * sin(g * PI), .5);
  return pal(g) * (.6 + uSize * .6) * anyTouch(); }` },

  { id: 'waves', name: 'Waves', cat: 'wash', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv); vec3 c = vec3(0); vec2 ce = tcenter(); float N = 2. + floor(uDensity * 6.);
  for(int k = 0; k < 8; k++){ if(float(k) >= N) break; float fk = float(k);
    float y = ce.y + sin(p.x * (2. + fk) + T * (1. + fk * .3)) * (.05 + uSize * .3) * (1. - fk / N * .5);
    c += pal(fk / N) * exp(-abs(p.y - y) * (40. - uFlow * 35.)); }
  return c * anyTouch(); }` },

  { id: 'liquid', name: 'Liquid', cat: 'wash', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv) * (1. + uDensity * 3.); vec2 c = tcenter(); p += (c - vec2(A * .5, .5)) * .5;
  vec2 q = vec2(fbm(p + T * .1), fbm(p + 5.2 - T * .1)); vec2 r = vec2(fbm(p + 4. * q + 1.7 + T * .15), fbm(p + 4. * q + 9.2));
  float v = fbm(p + (2. + uFlow * 4.) * r); vec3 n = nearest(asp(uv));
  return pal(v * 1.3) * smoothstep(.2, .9, v) * mix(1., exp(-n.x * 2.), 1. - uSize) * anyTouch() * 1.5; }` },

  { id: 'kplasma', name: 'Kaleido plasma', cat: 'wash', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv) - tcenter(); float N = 3. + floor(uDensity * 9.); float a = atan(p.y, p.x); float r = length(p);
  a = mod(a, TAU / N); a = abs(a - PI / N); p = vec2(cos(a), sin(a)) * r * (2. + uSize * 6.);
  float v = sin(p.x * 3. + T) + sin(p.y * 4. - T * 1.3) + sin(length(p) * 3. - T * .7);
  return pal(.5 + .5 * sin(v * (1. + uFlow * 2.))) * smoothstep(-.5, 1.5, v) * anyTouch(); }` },

  { id: 'clouds', name: 'Clouds', cat: 'wash', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv) * (1. + uDensity * 4.); float v = fbm(p + vec2(T * .2, 0.) + fbm(p * 2. - T * .1) * uFlow * 2.);
  vec3 n = nearest(asp(uv)); float light = exp(-n.x * (3. - uSize * 2.5)) * n.y;
  return pal(v + light * .3) * smoothstep(.3, .7, v) * light * 1.6; }` },

  { id: 'prism', name: 'Prism', cat: 'wash', src: `
vec3 fx(vec2 uv){ vec2 p = asp(uv) - tcenter(); p *= rot(T * .1 * (uFlow * 2. - 1.)); float N = 2. + floor(uDensity * 10.);
  float b = fract(p.x * N * .5 + p.y * .3); float tri = abs(b * 2. - 1.); float m = smoothstep(.4 - uSize * .3, .5, tri);
  return pal(fract(p.x * .5 + .5)) * m * exp(-length(p) * .8) * anyTouch() * 1.3; }` },

  { id: 'solid', name: 'Solid', cat: 'wash', flash: true, src: `
vec3 fx(vec2 uv){ vec3 n = nearest(asp(uv)); float h = uFlow; return pal(mix(uSize, 1. - n.x * .5, h)) * anyTouch(); }` },

  { id: 'split', name: 'Split', cat: 'wash', src: `
vec3 fx(vec2 uv){ vec2 c = tcenter() / vec2(A, 1.); float s = .005 + uSize * .1;
  float l = smoothstep(c.x - s, c.x + s, uv.x); float u = smoothstep(c.y - s, c.y + s, uv.y);
  vec3 a = mix(pal(0.), pal(.5), l), b = mix(pal(.5), pal(1.), l);
  return mix(mix(a, b, u), pal(.5 + .5 * sin(T)), uFlow * .3) * anyTouch(); }` },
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
  { id: 'sim', name: 'Sim' },
];

export function allEffects(){ return [...EFFECTS, ...SIMS]; }

// Builds DMX universes from the LED grid + palette fixtures, and decodes the desk control fixture.

export const PIXEL_ORDERS = ['RGB', 'GRB', 'BGR', 'BRG', 'RGBW', 'GRBW'];
export const LAYOUTS = [
  { id: 'rows', name: 'Rækker (venstre→højre)' },
  { id: 'snake', name: 'Slange (zigzag rækker)' },
  { id: 'cols', name: 'Kolonner (bund→top)' },
  { id: 'snakecols', name: 'Slange (zigzag kolonner)' },
];
export const PROFILES = {
  'RGB': 3, 'RGBW': 4, 'RGBA': 4, 'RGBWA': 5, 'CMY': 3, 'RGB 16-bit': 6, 'Dim+RGB': 4, 'Dim+RGBW': 5, 'RGB+Dim': 4, 'Dim16+RGB': 5,
};

// Control fixture (desk → Lightpad), 14 channels
export const CONTROL_CHANNELS = [
  { ch: 1, key: 'master', name: 'Master' },
  { ch: 2, key: 'effect', name: 'Effekt (lag 1)' },
  { ch: 3, key: 'palette', name: 'Palette' },
  { ch: 4, key: 'size', name: 'Size' },
  { ch: 5, key: 'heat', name: 'Heat' },
  { ch: 6, key: 'trails', name: 'Trails' },
  { ch: 7, key: 'flow', name: 'Flow' },
  { ch: 8, key: 'speed', name: 'Speed' },
  { ch: 9, key: 'density', name: 'Density' },
  { ch: 10, key: 'mirror', name: 'Spejl (0–4 i 5 trin)' },
  { ch: 11, key: 'bpm', name: 'BPM (værdi + 60)' },
  { ch: 12, key: 'sync', name: 'Tempo-sync (>127)' },
  { ch: 13, key: 'latch', name: 'Latch: output uden touch (>127)' },
  { ch: 14, key: 'blackout', name: 'Blackout (>127)' },
];

function cellIndex(i, cols, rows, layout, flipY){
  // i = running pixel index along the cable → grid (x, y) where y=0 is TOP row
  let x, y;
  if(layout === 'cols' || layout === 'snakecols'){
    x = Math.floor(i / rows); y = i % rows; if(layout === 'snakecols' && x % 2) y = rows - 1 - y;
    y = rows - 1 - y; // columns run bottom → top
  } else {
    y = Math.floor(i / cols); x = i % cols; if(layout === 'snake' && y % 2) x = cols - 1 - x;
  }
  if(flipY) y = rows - 1 - y;
  return [x, y];
}

const int = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(+v || 0)));
function writePixels(px, grid, gridPixels, U){
  const [cols, rows] = grid; const order = PIXEL_ORDERS.includes(px.order) ? px.order : 'RGB'; const ch = order.length;
  let u = int(px.universe, 0, 32767), a = int(px.address, 1, 512) - 1;
  const total = cols * rows;
  for(let i = 0; i < total; i++){
    if(a + ch > 512){ u++; a = 0; }   // a pixel never splits across universes
    const [x, y] = cellIndex(i, cols, rows, px.layout, px.flipY);
    const gy = rows - 1 - y; // readPixels has y=0 at bottom
    const k = (gy * cols + x) * 4;
    let r = gridPixels[k], g = gridPixels[k + 1], b = gridPixels[k + 2];
    if(px.gamma){ r = gam(r); g = gam(g); b = gam(b); }
    let w = 0; if(order.includes('W')){ w = Math.min(r, g, b); r -= w; g -= w; b -= w; }
    const d = U(u); const vals = { R: r, G: g, B: b, W: w };
    const lvl = px.level === undefined ? 1 : px.level;
    for(let c = 0; c < ch; c++) d[a + c] = Math.round(vals[order[c]] * lvl);
    a += ch;
  }
}

// groups: [{ ...pixel patch fields, cols, rows, pixels: Uint8Array }]
export function buildUniverses(cfg, grid, gridPixels, palette, level, groups = []){
  const out = new Map();
  const U = u => { if(!out.has(u)) out.set(u, new Uint8Array(512)); return out.get(u); };
  if(cfg.pixels.enabled) writePixels(cfg.pixels, grid, gridPixels, U);
  for(const g of groups){ if(g.enabled && g.pixels) writePixels(g, [g.cols, g.rows], g.pixels, U); }
  ['high', 'mid', 'low'].forEach((name, idx) => {
    const f = cfg.fixtures[name]; if(!f || !f.enabled) return;
    const col = palette[2 - idx].map(v => v * level);
    writeFixture(U(int(f.universe, 0, 32767)), int(f.address, 1, 512) - 1, f.profile, col, level);
  });
  return out;
}

function gam(v){ return Math.round(255 * Math.pow(v / 255, 2.2)); }
const b8 = v => Math.round(Math.min(1, Math.max(0, v)) * 255);

export function writeFixture(d, a, profile, [r, g, b], level){
  const put = (o, v) => { if(a + o >= 0 && a + o < 512) d[a + o] = v; };
  const w = Math.min(r, g, b);
  switch(profile){
    case 'RGB': put(0, b8(r)); put(1, b8(g)); put(2, b8(b)); break;
    case 'RGBW': put(0, b8(r - w)); put(1, b8(g - w)); put(2, b8(b - w)); put(3, b8(w)); break;
    case 'RGBA': { const am = Math.min(r, g * 2) * 0.5; put(0, b8(r - am)); put(1, b8(g - am * .5)); put(2, b8(b)); put(3, b8(am)); break; }
    case 'RGBWA': { const am = Math.min(r - w, (g - w) * 2) * 0.5; put(0, b8(r - w - am)); put(1, b8(g - w - am * .5)); put(2, b8(b - w)); put(3, b8(w)); put(4, b8(am)); break; }
    case 'CMY': {
      // CMY fixtures have their own dimmer; we send full-colour mix, intensity goes on a separate channel if you add one
      const mx = Math.max(r, g, b, 1e-4); put(0, b8(1 - r / mx)); put(1, b8(1 - g / mx)); put(2, b8(1 - b / mx)); break; }
    case 'RGB 16-bit': [r, g, b].forEach((v, i) => { const x = Math.round(Math.min(1, Math.max(0, v)) * 65535); put(i * 2, x >> 8); put(i * 2 + 1, x & 255); }); break;
    case 'Dim+RGB': { const mx = Math.max(r, g, b, 1e-4); put(0, b8(mx)); put(1, b8(r / mx)); put(2, b8(g / mx)); put(3, b8(b / mx)); break; }
    case 'RGB+Dim': { const mx = Math.max(r, g, b, 1e-4); put(0, b8(r / mx)); put(1, b8(g / mx)); put(2, b8(b / mx)); put(3, b8(mx)); break; }
    case 'Dim+RGBW': { const mx = Math.max(r, g, b, 1e-4); put(0, b8(mx)); put(1, b8((r - w) / mx)); put(2, b8((g - w) / mx)); put(3, b8((b - w) / mx)); put(4, b8(w / mx)); break; }
    case 'Dim16+RGB': { const mx = Math.max(r, g, b, 1e-4); const x = Math.round(mx * 65535); put(0, x >> 8); put(1, x & 255); put(2, b8(r / mx)); put(3, b8(g / mx)); put(4, b8(b / mx)); break; }
  }
}

export function universeSummary(cfg, grid){
  return groupSummary(cfg.pixels, grid);
}
export function groupSummary(px, grid){
  const ch = (PIXEL_ORDERS.includes(px.order) ? px.order : 'RGB').length; const total = grid[0] * grid[1];
  let u = int(px.universe, 0, 32767), a = int(px.address, 1, 512) - 1;
  for(let i = 0; i < total; i++){ if(a + ch > 512){ u++; a = 0; } a += ch; }
  return { pixels: total, channels: total * ch, perUniverse: Math.floor(512 / ch), universes: px.enabled ? u - px.universe + 1 : 0,
    firstUniverse: px.universe, lastUniverse: u, lastAddress: a };
}

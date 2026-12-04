// LOW / MID / HIGH palettes. Colours as hex; converted to linear-ish 0..1 floats for the GPU.
export const PALETTES = [
  { name: 'Fire', c: ['#3a0300', '#ff3c00', '#ffd27a'] },
  { name: 'Ice', c: ['#001a40', '#008cff', '#d9f4ff'] },
  { name: 'Neon', c: ['#2b0040', '#ff00a8', '#00f0ff'] },
  { name: 'Forest', c: ['#001a07', '#1fbf4a', '#e8ff8a'] },
  { name: 'Sunset', c: ['#2a0038', '#ff2f5b', '#ffb000'] },
  { name: 'Ocean', c: ['#000d26', '#00a7a0', '#7affd6'] },
  { name: 'Lava', c: ['#1a0000', '#c80000', '#ff8a00'] },
  { name: 'Ultraviolet', c: ['#0a0030', '#5a00ff', '#ff4dff'] },
  { name: 'White', c: ['#201a14', '#ffb46b', '#ffffff'] },
  { name: 'Cold white', c: ['#0b1020', '#8fb4ff', '#ffffff'] },
  { name: 'Red/Blue', c: ['#ff0010', '#3a0060', '#0030ff'] },
  { name: 'Tequila', c: ['#ff2000', '#ff9000', '#ffee00'] },
  { name: 'Acid', c: ['#002000', '#00ff40', '#f0ff00'] },
  { name: 'Pink', c: ['#300018', '#ff3d8b', '#ffd1e6'] },
  { name: 'Mono red', c: ['#000000', '#600000', '#ff0000'] },
  { name: 'Mono blue', c: ['#000000', '#001060', '#0040ff'] },
  { name: 'Gold', c: ['#1a0d00', '#b36b00', '#fff0b0'] },
  { name: 'Cyber', c: ['#00ffd5', '#2200ff', '#ff0066'] },
  { name: 'Theatre', c: ['#140800', '#ff9a3c', '#fff4e0'] },
  { name: 'Rainbow', c: ['#ff0040', '#00ff60', '#4000ff'] },
];

export function hexToRgb(h){
  h = h.replace('#', '');
  if(h.length === 3) h = h.split('').map(x => x + x).join('');
  const n = parseInt(h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export function rgbToHex([r, g, b]){
  const t = v => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0');
  return '#' + t(r) + t(g) + t(b);
}
export function rgbToHsv([r, g, b]){
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if(d){ if(mx === r) h = ((g - b) / d) % 6; else if(mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h /= 6; if(h < 0) h += 1; }
  return [h, mx ? d / mx : 0, mx];
}
export function hsvToRgb([h, s, v]){
  const i = Math.floor(h * 6), f = h * 6 - i, p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
  return [[v, t, p], [q, v, p], [p, v, t], [p, q, v], [t, p, v], [v, p, q]][((i % 6) + 6) % 6];
}
export function mixPal(a, b, k){ return a.map((c, i) => c.map((v, j) => v + (b[i][j] - v) * k)); }

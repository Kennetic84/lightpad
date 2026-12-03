// node tests/run.js — checks DMX building and Art-Net / sACN packet layout
const assert = require('assert');
const { artDmx, parseArtDmx, sacnPacket, parseSacn, sacnMulticast } = require('../bridge/bridge.js');
let n = 0; const ok = (name, f) => { f(); n++; console.log('✓', name); };

ok('Art-Net packet round-trip', () => {
  const d = new Uint8Array(512); d[0] = 255; d[511] = 7;
  const b = artDmx(0x1234, d); assert.equal(b.length, 530); assert.equal(b.toString('ascii', 0, 7), 'Art-Net');
  assert.equal(b.readUInt16LE(8), 0x5000); assert.equal(b[14], 0x34); assert.equal(b[15], 0x12);
  const p = parseArtDmx(b); assert.equal(p.universe, 0x1234); assert.equal(p.data[0], 255); assert.equal(p.data[511], 7);
});
ok('Art-Net sequence runs 1..255', () => { let last; for(let i = 0; i < 300; i++){ last = artDmx(3, new Uint8Array(512))[12]; assert.ok(last >= 1 && last <= 255); } });
ok('sACN packet layout (E1.31)', () => {
  const d = new Uint8Array(512); d[0] = 10; d[511] = 99;
  const b = sacnPacket(7, d, 'Test'); assert.equal(b.length, 638);
  assert.equal(b.readUInt16BE(0), 0x0010); assert.equal(b.toString('ascii', 4, 13), 'ASC-E1.17');
  assert.equal(b.readUInt16BE(16) & 0x0fff, 638 - 16); assert.equal(b.readUInt16BE(38) & 0x0fff, 638 - 38); assert.equal(b.readUInt16BE(115) & 0x0fff, 638 - 115);
  assert.equal(b[108], 100); assert.equal(b.readUInt16BE(113), 7); assert.equal(b.readUInt16BE(123), 513);
  const p = parseSacn(b); assert.equal(p.universe, 7); assert.equal(p.data[0], 10); assert.equal(p.data[511], 99);
});
ok('sACN stream terminated flag', () => { assert.equal(sacnPacket(1, new Uint8Array(512), 'x', 100, true)[112], 0x40); assert.equal(sacnPacket(1, new Uint8Array(512))[112], 0); });
ok('sACN multicast address', () => { assert.equal(sacnMulticast(1), '239.255.0.1'); assert.equal(sacnMulticast(300), '239.255.1.44'); });

(async () => {
  const dmx = await import('../js/dmx.js');
  ok('pixel patch: 170 RGB pixels per universe, never split', () => {
    const cfg = { pixels: { enabled: true, universe: 0, address: 1, order: 'RGB', layout: 'rows', flipY: false, gamma: false, level: 1 }, fixtures: {} };
    const grid = [20, 10]; const px = new Uint8Array(200 * 4).fill(200);
    const u = dmx.buildUniverses(cfg, grid, px, [[0, 0, 0], [0, 0, 0], [0, 0, 0]], 1);
    assert.deepEqual([...u.keys()], [0, 1]); assert.equal(u.get(0)[509], 200); assert.equal(u.get(0)[510], 0); assert.equal(u.get(1)[89], 200); assert.equal(u.get(1)[90], 0);
    const s = dmx.universeSummary(cfg, grid); assert.equal(s.universes, 2); assert.equal(s.lastUniverse, 1);
  });
  ok('pixel patch: snake layout + top-left first', () => {
    const cfg = { pixels: { enabled: true, universe: 0, address: 1, order: 'RGB', layout: 'snake', flipY: false, gamma: false, level: 1 }, fixtures: {} };
    // 3x2 grid; readPixels row 0 = bottom. Mark top-right pixel red, bottom-right blue
    const px = new Uint8Array(6 * 4); const set = (x, yBottom, r, g, b) => { const k = (yBottom * 3 + x) * 4; px[k] = r; px[k + 1] = g; px[k + 2] = b; };
    set(2, 1, 255, 0, 0); set(2, 0, 0, 0, 255);
    const d = dmx.buildUniverses(cfg, [3, 2], px, [[0, 0, 0], [0, 0, 0], [0, 0, 0]], 1).get(0);
    assert.equal(d[6], 255);          // pixel 3 = top-right
    assert.equal(d[11], 255);         // pixel 4 = bottom-right (snake comes back)
  });
  ok('RGBW extracts white', () => { const d = new Uint8Array(512); dmx.writeFixture(d, 0, 'RGBW', [1, 1, .5], 1); assert.deepEqual([...d.slice(0, 4)], [128, 128, 0, 128]); });
  ok('16-bit fixture', () => { const d = new Uint8Array(512); dmx.writeFixture(d, 10, 'RGB 16-bit', [1, 0, .5], 1); assert.deepEqual([...d.slice(10, 16)], [255, 255, 0, 0, 128, 0]); });
  ok('fixtures follow palette x level', () => {
    const cfg = { pixels: { enabled: false, order: 'RGB' }, fixtures: { high: { enabled: true, universe: 5, address: 1, profile: 'RGB' }, low: { enabled: true, universe: 5, address: 4, profile: 'RGB' } } };
    const d = dmx.buildUniverses(cfg, [1, 1], new Uint8Array(4), [[1, 0, 0], [0, 1, 0], [0, 0, 1]], .5).get(5);
    assert.deepEqual([...d.slice(0, 6)], [0, 0, 128, 128, 0, 0]);
  });
  ok('bad patch values are clamped, never throw', () => {
    const cfg = { pixels: { enabled: true, universe: -3, address: 0, order: 'XYZ', layout: 'rows', level: 1 }, fixtures: { high: { enabled: true, universe: '', address: 900, profile: 'RGB' } } };
    const u = dmx.buildUniverses(cfg, [2, 1], new Uint8Array(8).fill(9), [[0, 0, 0], [0, 0, 0], [1, 1, 1]], 1);
    assert.equal(u.get(0)[0], 9);
  });
  console.log(`\n${n} tests ok`);
})().catch(e => { console.error(e); process.exit(1); });

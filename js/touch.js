// Multitouch → 10 slots (x, y, amount, age) + velocity. Mouse works as one finger.
export function foldPoint(mode, x, y, aspect){
  if(mode === 1) x = x > .5 ? 1 - x : x;
  else if(mode === 2) y = y > .5 ? 1 - y : y;
  else if(mode === 3){ x = x > .5 ? 1 - x : x; y = y > .5 ? 1 - y : y; }
  else if(mode === 4){
    let px = (x - .5) * aspect, py = y - .5; const r = Math.hypot(px, py); let a = Math.atan2(py, px);
    const seg = Math.PI * 2 / 6; a = ((a + Math.PI) % seg + seg) % seg; a = Math.abs(a - seg / 2) + Math.PI - seg / 2;
    x = Math.cos(a) * r / aspect + .5; y = Math.sin(a) * r + .5;
  }
  return [x, y];
}

export class Touches {
  constructor(el){
    this.el = el; this.slots = Array.from({ length: 10 }, () => ({ id: null, x: .5, y: .5, rx: .5, ry: .5, vx: 0, vy: 0, down: false, amt: 0, t0: 0, lt: 0 }));
    this.arr = new Float32Array(40); this.vel = new Float32Array(20); this.rel = new Float32Array(20).fill(99); this.downArr = new Array(10).fill(false);
    this.mirror = 0; this.aspect = 16 / 9; this.attack = 0.05; this.release = 0.6; this.listeners = [];
    const opt = { passive: false };
    el.addEventListener('pointerdown', e => this.down(e), opt);
    el.addEventListener('pointermove', e => this.move(e), opt);
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => el.addEventListener(n, e => this.up(e), opt));
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  pos(e){ const r = this.el.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height]; }
  down(e){
    e.preventDefault(); try { this.el.setPointerCapture(e.pointerId); } catch(_){}
    const free = s => !s.reserved && !s.down;
    let s = this.slots.find(s => s.id === e.pointerId) || this.slots.find(s => free(s) && s.amt < 0.01) || this.slots.find(free);
    if(!s) return;
    const [x, y] = this.pos(e); const t = performance.now() / 1000;
    Object.assign(s, { id: e.pointerId, rx: x, ry: y, x, y, vx: 0, vy: 0, down: true, t0: t, lt: t, amt: s.amt });
    this.listeners.forEach(f => f('down', s));
  }
  move(e){
    const s = this.slots.find(s => s.id === e.pointerId && s.down); if(!s) return;
    e.preventDefault();
    const [x, y] = this.pos(e); const t = performance.now() / 1000; const dt = Math.max(1 / 240, t - s.lt);
    s.vx = s.vx * .6 + ((x - s.rx) / dt) * .4; s.vy = s.vy * .6 + ((y - s.ry) / dt) * .4;
    s.rx = x; s.ry = y; s.lt = t;
  }
  up(e){ const s = this.slots.find(s => s.id === e.pointerId && s.down); if(!s) return; s.down = false; s.id = null; s.tUp = performance.now() / 1000; this.listeners.forEach(f => f('up', s)); }
  // external/simulated touches (desk triggers, demo)
  inject(i, x, y, down){ const s = this.slots[i]; s.rx = x; s.ry = y; const t = performance.now() / 1000; if(down && !s.down) s.t0 = t; if(!down && s.down) s.tUp = t; s.down = down; }
  update(dt){
    const t = performance.now() / 1000; let anyDown = 0, maxAmt = 0;
    this.slots.forEach((s, i) => {
      const target = s.down ? 1 : 0;
      const rate = s.down ? dt / Math.max(0.001, this.attack) : dt / Math.max(0.001, this.release);
      if(target > s.amt) s.amt = Math.min(1, s.amt + rate); else if(target < s.amt) s.amt = Math.max(0, s.amt - rate);
      if(!s.down){ s.vx *= 0.9; s.vy *= 0.9; } else if(t - s.lt > 0.05){ s.vx *= 0.8; s.vy *= 0.8; }
      const [fx, fy] = foldPoint(this.mirror, s.rx, s.ry, this.aspect); s.x = fx; s.y = fy;
      this.arr[i * 4] = fx; this.arr[i * 4 + 1] = fy; this.arr[i * 4 + 2] = s.amt; this.arr[i * 4 + 3] = t - s.t0;
      this.vel[i * 2] = s.vx; this.vel[i * 2 + 1] = s.vy; this.downArr[i] = s.down;
      if(s.prevDown && !s.down && !(s.tUp > s.t0)) s.tUp = t;   // catches every way a finger can end (pointer, remote, loop)
      s.prevDown = s.down;
      // two-shot timing: x = seconds since release (-1 while held), y = how long it was / has been held
      if(s.down){ this.rel[i * 2] = -1; this.rel[i * 2 + 1] = t - s.t0; } else if(s.tUp){ this.rel[i * 2] = t - s.tUp; this.rel[i * 2 + 1] = s.tUp - s.t0; }
      if(s.down) anyDown = 1; maxAmt = Math.max(maxAmt, s.amt);
    });
    return { anyDown, maxAmt };
  }
  count(){ return this.slots.filter(s => s.down).length; }
}

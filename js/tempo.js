// Tempo clock: tap, sync, nudge, x2, /2, external BPM.
export class Tempo {
  constructor(bpm = 120){
    this.bpm = bpm; this.origin = performance.now() / 1000; this.taps = [];
    this.source = 'intern'; // intern | pult | lyd
  }
  now(){ return performance.now() / 1000; }
  beats(t = this.now()){ return (t - this.origin) * this.bpm / 60; }
  setBpm(b){
    b = Math.max(20, Math.min(300, b));
    const t = this.now(), cur = this.beats(t);       // keep phase continuous
    this.bpm = b; this.origin = t - cur * 60 / b;
  }
  tap(){
    const t = this.now();
    if(this.taps.length && t - this.taps[this.taps.length - 1] > 2) this.taps = [];
    this.taps.push(t); if(this.taps.length > 8) this.taps.shift();
    if(this.taps.length >= 2){
      const iv = []; for(let i = 1; i < this.taps.length; i++) iv.push(this.taps[i] - this.taps[i - 1]);
      iv.sort((a, b) => a - b); const med = iv[Math.floor(iv.length / 2)];
      this.bpm = Math.max(20, Math.min(300, 60 / med));
    }
    this.origin = t;          // the tap is a downbeat
  }
  sync(){ this.origin = this.now(); }
  // re-align so the current beat lands on the next downbeat of the bar
  syncBar(){ const t = this.now(); const b = this.beats(t); this.origin = t - (b - Math.floor(b / 4) * 4 - (b % 1)) * 60 / this.bpm; this.origin = t; }
  nudge(ms){ this.origin += ms / 1000; }
  double(){ this.setBpm(this.bpm * 2); }
  half(){ this.setBpm(this.bpm / 2); }
  state(){
    const b = this.beats();
    return { beat: b - Math.floor(b), bar: (b / 4) - Math.floor(b / 4), beatCount: Math.floor(b), bpm: this.bpm, beatInBar: Math.floor(b) % 4 };
  }
}

// Simple onset/beat detector for microphone input (works on localhost / https, not inside sandboxed previews).
export class AudioBeat {
  constructor(onBeat){ this.onBeat = onBeat; this.ok = false; this.level = 0; }
  async start(){
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    this.ctx = new AudioContext(); const src = this.ctx.createMediaStreamSource(stream);
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 150;
    this.an = this.ctx.createAnalyser(); this.an.fftSize = 1024; src.connect(lp); lp.connect(this.an);
    this.buf = new Float32Array(this.an.fftSize); this.avg = 0; this.last = 0; this.ok = true; this.stream = stream;
  }
  stop(){ if(this.stream) this.stream.getTracks().forEach(t => t.stop()); if(this.ctx) this.ctx.close(); this.ok = false; }
  poll(){
    if(!this.ok) return;
    this.an.getFloatTimeDomainData(this.buf);
    let e = 0; for(const v of this.buf) e += v * v; e = Math.sqrt(e / this.buf.length);
    this.level = e; this.avg = this.avg * 0.97 + e * 0.03;
    const t = performance.now();
    if(e > this.avg * 1.5 && e > 0.01 && t - this.last > 280){ this.last = t; this.onBeat(); }
  }
}

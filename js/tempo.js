// Tempo clock: tap, sync, nudge, x2, /2, external BPM.
export class Tempo {
  constructor(bpm = 120){
    this.bpm = bpm; this.origin = performance.now() / 1000; this.taps = []; this.barOff = 0;
    this.source = 'intern'; // intern | pult | lyd
    this.locked = false;    // true = Resolume decides the BPM: tap, x2, desk, microphone and the tablet only move the beat, not the speed
  }
  now(){ return performance.now() / 1000; }
  beats(t = this.now()){ return (t - this.origin) * this.bpm / 60; }
  setBpm(b, force){
    if(this.locked && !force) return;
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
      this.setBpm(60 / med);
    }
    this.downbeat(t);          // the tap is a downbeat
  }
  // a kick from the microphone: never resets the beat. Tempo is only taken from a steady run of kicks, and the phase is
  // nudged a little towards each kick that lands near a beat – so talking or a random noise can't make the picture jump
  onset(){
    const t = this.now(); const on = this.onsets || (this.onsets = []);
    if(on.length && t - on[on.length - 1] > 3) on.length = 0;
    on.push(t); if(on.length > 12) on.shift();
    if(on.length >= 6){
      const iv = []; for(let i = 1; i < on.length; i++){ let d = on[i] - on[i - 1]; while(d > 0 && 60 / d < 80) d /= 2; while(60 / d > 170) d *= 2; iv.push(d); }
      iv.sort((a, b) => a - b); const med = iv[Math.floor(iv.length / 2)];
      const steady = iv.filter(d => Math.abs(d - med) / med < .08).length >= iv.length * .7;   // most kicks agree = real music
      if(steady){ const est = 60 / med; if(Math.abs(est - this.bpm) / this.bpm > .15) this.setBpm(est); else this.setBpm(this.bpm * .85 + est * .15); }
    }
    const b = this.beats(t), err = b - Math.round(b);
    if(Math.abs(err) < .2) this.origin += err * 60 / this.bpm * .25;   // gentle phase pull, no jump
  }
  // make this moment the "1" WITHOUT resetting the beat count: it moves at most half a beat, so everything that counts
  // beats (latched fingers, per-finger rates, Auto, growth) carries on instead of jumping back to beat 0
  downbeat(t = this.now()){ const n = Math.round(this.beats(t)); this.origin = t - n * 60 / this.bpm; this.barOff = ((n % 4) + 4) % 4; }
  sync(){ this.downbeat(); }
  nudge(ms){ this.origin += ms / 1000; }
  double(){ this.setBpm(this.bpm * 2); }
  half(){ this.setBpm(this.bpm / 2); }
  state(){
    const b = this.beats();
    const bb = (b - this.barOff) / 4;
    return { beat: b - Math.floor(b), bar: bb - Math.floor(bb), beatCount: Math.floor(b), bpm: this.bpm, beatInBar: (((Math.floor(b) - this.barOff) % 4) + 4) % 4 };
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

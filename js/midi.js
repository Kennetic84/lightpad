// Web MIDI: any controller (APC, Launchpad, nanoKONTROL …) with MIDI-learn.
export class Midi {
  constructor(onMsg){ this.onMsg = onMsg; this.access = null; this.inputs = []; this.ok = false; this.error = ''; }
  async start(){
    if(!navigator.requestMIDIAccess) throw new Error('Web MIDI findes ikke i denne browser (brug Chrome/Edge)');
    this.access = await navigator.requestMIDIAccess({ sysex: false });
    const bind = () => {
      this.inputs = [...this.access.inputs.values()];
      this.inputs.forEach(i => { i.onmidimessage = e => this.parse(e.data, i.name); });
      this.onChange && this.onChange(this.inputs);
    };
    this.access.onstatechange = bind; bind(); this.ok = true;
  }
  parse(d, dev){
    const st = d[0] & 0xf0, ch = (d[0] & 0x0f) + 1;
    if(st === 0xb0) this.onMsg({ type: 'cc', ch, num: d[1], val: d[2] / 127, dev });
    else if(st === 0x90) this.onMsg({ type: 'note', ch, num: d[1], val: d[2] / 127, on: d[2] > 0, dev });
    else if(st === 0x80) this.onMsg({ type: 'note', ch, num: d[1], val: 0, on: false, dev });
    else if(st === 0xe0) this.onMsg({ type: 'pb', ch, num: 0, val: ((d[2] << 7) | d[1]) / 16383, dev });
  }
}
export const midiKey = m => `${m.type}:${m.ch}:${m.num}`;
export const midiLabel = k => { if(!k) return '–'; const [t, ch, n] = k.split(':'); return t === 'cc' ? `CC ${n} · ch ${ch}` : t === 'note' ? `Note ${n} · ch ${ch}` : `Pitch · ch ${ch}`; };

// WebSocket client for the local Lightpad bridge (Art-Net / sACN in and out).
export class BridgeClient {
  constructor(){ this.ws = null; this.url = ''; this.status = 'off'; this.onDmx = null; this.onStatus = null; this.info = {}; this.retry = null; this.sent = 0; }
  connect(url){
    this.url = url; clearTimeout(this.retry);
    if(this.ws){ try { this.ws.onclose = null; this.ws.close(); } catch(_){} }
    if(!url){ this.set('off'); return; }
    let ws; try { ws = new WebSocket(url); } catch(e){ this.set('error'); return; }
    ws.binaryType = 'arraybuffer'; this.ws = ws; this.set('connecting');
    ws.onopen = () => { this.set('online'); if(this.cfg) this.config(this.cfg); this.onOpen && this.onOpen(); };
    ws.onclose = () => { this.ws = null; this.set('offline'); this.retry = setTimeout(() => this.connect(this.url), 2000); };
    ws.onerror = () => {};
    ws.onmessage = ev => {
      if(typeof ev.data === 'string'){ try { const m = JSON.parse(ev.data); if(m.t === 'ndiok'){ this.ndiInflight = Math.max(0, (this.ndiInflight || 0) - 1); return; } if(m.t === 'info'){ this.info = m; this.onStatus && this.onStatus(this.status, m); } else if(m.t === 'relay' && this.onRelay) this.onRelay(m); else if((m.t === 'ndi' || m.t === 'ndistat') && this.onNdi) this.onNdi(m); else if(m.t === 'yt' && this.onYt) this.onYt(m); else if(m.t === 'rz' && this.onRz) this.onRz(m); } catch(_){} return; }
      const v = new DataView(ev.data); if(v.byteLength < 3) return;
      const u = v.getUint16(0); const data = new Uint8Array(ev.data, 2);
      this.onDmx && this.onDmx(u, data);
    };
  }
  set(s){ this.status = s; this.onStatus && this.onStatus(s, this.info); }
  config(cfg){ this.cfg = cfg; if(this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify({ t: 'config', ...cfg })); }
  relay(obj){ if(this.ws && this.ws.readyState === 1 && this.ws.bufferedAmount < 1 << 16) this.ws.send(JSON.stringify({ t: 'relay', ...obj })); }
  json(obj){ if(this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(obj)); }
  // raw binary (NDI frames); skipped when the socket is backed up so video never builds latency
  sendRaw(buf){ if(!this.ws || this.ws.readyState !== 1 || this.ws.bufferedAmount > 8 << 20) return false; this.ws.send(buf); return true; }
  // universes: Map<number, Uint8Array(512)>
  send(universes){
    if(!this.ws || this.ws.readyState !== 1 || this.ws.bufferedAmount > 1 << 20) return false;
    const n = universes.size; const buf = new Uint8Array(4 + n * 514); const v = new DataView(buf.buffer);
    buf[0] = 76; buf[1] = 80; v.setUint16(2, n); let o = 4;
    for(const [u, d] of universes){ v.setUint16(o, u); buf.set(d, o + 2); o += 514; }
    this.ws.send(buf); this.sent++; return true;
  }
}

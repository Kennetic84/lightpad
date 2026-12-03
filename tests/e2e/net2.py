# End-to-end: app -> bridge -> Art-Net/sACN out, and desk Art-Net in -> app
import socket, struct, threading, time, json
from playwright.sync_api import sync_playwright
got = {}
def listen(port, key, group=None):
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    try: s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEPORT, 1)
    except: pass
    s.bind(('', port))
    if group:
        mreq = struct.pack('4sl', socket.inet_aton(group), socket.INADDR_ANY); s.setsockopt(socket.IPPROTO_IP, socket.IP_ADD_MEMBERSHIP, mreq)
    s.settimeout(0.5); t0 = time.time()
    while time.time() - t0 < 25:
        try: d, a = s.recvfrom(2000)
        except socket.timeout: continue
        got.setdefault(key, []).append(d)
def artdmx(u, data):
    return b'Art-Net\0' + struct.pack('<H', 0x5000) + struct.pack('>H', 14) + bytes([1, 0, u & 255, u >> 8]) + struct.pack('>H', 512) + bytes(data)
threading.Thread(target=listen, args=(6454, 'art'), daemon=True).start()
threading.Thread(target=listen, args=(5568, 'sacn', '239.255.0.1'), daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width':1300,'height':850}); logs=[]
    pg.on('pageerror', lambda e: logs.append(str(e)))
    pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    pg.evaluate("""(()=>{const L=window.lightpad; Object.assign(L.S.out,{bridgeOn:true,bridgeUrl:'ws://localhost:8090/ws',dest:'127.0.0.1',proto:'artnet',cols:8,rows:8});
      L.E.setGrid(8,8); L.S.patch.fixtures.high.enabled=true; L.S.input.enabled=false; L.S.input.universe=15; L.S.latch=true; L.showPage('output');
      document.querySelector('[data-p="out.bridgeOn"]').checked=true; document.querySelector('[data-p="out.bridgeOn"]').dispatchEvent(new Event('change',{bubbles:true}));
      L.touches.inject(0,.5,.5,true);})()""")
    pg.wait_for_timeout(3000)
    st = pg.evaluate("window.lightpad.bridge.status"); print('bridge status', st)
    # desk: master 128, palette ch=255 (last), mirror 2 (ch10 ~ 120), bpm 140-60=80
    ctl = [0]*512; ctl[0]=128; ctl[2]=255; ctl[9]=120; ctl[10]=80
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    pg.evaluate("window.lightpad.S.tempo.source='pult'")
    for i in range(10): s.sendto(artdmx(15, ctl), ('127.0.0.1', 6454)); time.sleep(0.05)
    pg.wait_for_timeout(800)
    r = pg.evaluate("(()=>{const L=window.lightpad; return {master:L.S.faders.master, palIdx:L.S.palIdx, mirror:L.S.mirror, bpm:L.tempo.bpm}})()")
    print('desk applied', r)
    pg.screenshot(path='/tmp/s_output.png')
    # switch to sACN
    pg.evaluate("""(()=>{const L=window.lightpad; L.S.out.proto='sacn'; L.S.out.dest='multicast'; L.S.patch.pixels.universe=1; L.bridge.config({proto:'sacn',dest:'multicast',fps:40,input:null});})()""")
    pg.wait_for_timeout(2000)
    print('logs', logs)
    b.close()
arts = [d for d in got.get('art', []) if d[8:10] == b'\x00\x50']
print('artnet packets', len(arts), 'universes', sorted(set(d[14] | d[15] << 8 for d in arts)))
if arts:
    d = arts[-1]; print('first px', list(d[18:30]))
sac = got.get('sacn', []); print('sacn packets', len(sac), (list(sac[-1][126:135]) if sac else ''), (sac[-1][4:13] if sac else ''))

import socket, struct, threading, time
from playwright.sync_api import sync_playwright
got = []
def listen():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); s.bind(('', 6454)); s.settimeout(.5); t0=time.time()
    while time.time()-t0 < 20:
        try: d,_ = s.recvfrom(2000); got.append(d)
        except socket.timeout: pass
threading.Thread(target=listen, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width':1400,'height':900}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    pg.evaluate("window.lightpad.showPage('patch')"); pg.click('#addGrp'); pg.wait_for_timeout(200)
    # group: top strip 0-50% wide; light only left top
    pg.evaluate("""(()=>{const L=window.lightpad; Object.assign(L.S.patch.groups[0],{x:0,y:0,w:50,h:20,cols:10,rows:1,universe:21}); L.S.patch.pixels.enabled=false;
      L.S.layers.forEach(l=>l.fx=null); L.S.layers[0]={fx:'solid',opacity:1,blend:'add',on:true,hold:false}; L.S.faders.flow=0; L.S.faders.size=1;
      Object.assign(L.S.out,{bridgeOn:true,bridgeUrl:'ws://localhost:8090/ws',dest:'127.0.0.1'}); L.bridge.cfg={proto:'artnet',dest:'127.0.0.1',fps:40}; L.bridge.connect('ws://localhost:8090/ws');
      L.touches.inject(0,.5,.5,true);})()""")
    pg.wait_for_timeout(2500)
    pg.evaluate("window.lightpad.showPage('output')"); pg.wait_for_timeout(800); pg.screenshot(path='/tmp/groups_out.png')
    pg.evaluate("window.lightpad.showPage('patch')"); pg.wait_for_timeout(400); pg.screenshot(path='/tmp/groups_patch.png', full_page=True)
    print(errs); b.close()
arts = [d for d in got if d[8:10] == b'\x00\x50']
us = sorted(set(d[14] | d[15] << 8 for d in arts)); print('universes', us)
g = [d for d in arts if (d[14] | d[15] << 8) == 21]
if g: best = max(g, key=lambda d: sum(d[18:48])); print('group px', list(best[18:48]), len(g))

from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width':1400,'height':900}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.clear(); localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    pg.evaluate("""(()=>{const L=window.lightpad; window._dmx=0; const o=L.bridge.send.bind(L.bridge); L.bridge.send=m=>{let s=0; for(const d of m.values()) for(const v of d) s+=v; window._dmx=s; return o(m)};
      Object.assign(L.S.out,{bridgeOn:true,bridgeUrl:'ws://localhost:8090/ws',dest:'127.0.0.1'}); L.bridge.connect('ws://localhost:8090/ws'); L.touches.inject(0,.5,.5,true)})()""")
    pg.wait_for_timeout(2500); a = pg.evaluate('window._dmx'); pg.click('#liveBtn'); pg.wait_for_timeout(1500); bb = pg.evaluate('window._dmx')
    print('dmx sum live:', a, 'preview:', bb, errs); b.close()

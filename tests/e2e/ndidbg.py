from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width':1400,'height':900}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e))); logs=[]; pg.on('console', lambda m: logs.append(m.text))
    pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.clear(); localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    pg.evaluate("""(()=>{const L=window.lightpad; window._sent=0; const o=L.bridge.sendRaw.bind(L.bridge); L.bridge.sendRaw=b=>{window._sent++; return o(b)};
      Object.assign(L.S.out,{bridgeOn:true,bridgeUrl:'ws://localhost:8090/ws'}); L.S.out.ndi={on:true,name:'Lightpad',res:'640x360',fps:30}; L.bridge.connect('ws://localhost:8090/ws'); L.touches.inject(0,.5,.5,true)})()""")
    for i in range(4):
        pg.wait_for_timeout(1500); print(pg.evaluate("[window._sent, window.lightpad.E.ndiR ? 'R' : '-', window.lightpad.bridge.status]"))
    print(errs, [l for l in logs if 'GPU' not in l][:5]); b.close()

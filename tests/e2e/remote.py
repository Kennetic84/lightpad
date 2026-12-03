from playwright.sync_api import sync_playwright
setup = """(role)=>{const L=window.lightpad; L.S.out.remote=role; L.S.out.bridgeOn=true; L.S.out.bridgeUrl='ws://localhost:8090/ws'; L.bridge.cfg={proto:'artnet',dest:'127.0.0.1',fps:40}; L.bridge.connect('ws://localhost:8090/ws');}"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    A = b.new_context().new_page(); B = b.new_context().new_page(); errs=[]
    for pg in (A,B):
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    A.evaluate(setup, 'send'); B.evaluate(setup, 'recv'); A.wait_for_timeout(1500)
    A.evaluate("(()=>{const L=window.lightpad; L.touches.inject(0,.25,.75,true); L.S.faders.size=.9; L.S.layers[0].fx='fire'; L.setPalette(['#000000','#0000ff','#00ffff'],-1)})()")
    B.wait_for_timeout(1500)
    print(B.evaluate("(()=>{const L=window.lightpad; const s=L.touches.slots[0]; return {down:s.down, x:+s.rx.toFixed(2), size:L.S.faders.size, fx:L.S.layers[0].fx, pal:L.S.palette}})()"))
    A.evaluate("window.lightpad.touches.slots[0].down=false"); B.wait_for_timeout(800)
    print('released:', B.evaluate("window.lightpad.touches.slots[0].down"))
    A.evaluate("window.lightpad.touches.inject(0,.5,.5,true)"); B.wait_for_timeout(600); print('down again', B.evaluate("window.lightpad.touches.slots[0].down"))
    A.close(); B.wait_for_timeout(1500); print('after sender closed:', B.evaluate("window.lightpad.touches.slots[0].down"), errs)
    b.close()

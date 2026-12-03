from playwright.sync_api import sync_playwright
setup = """(role)=>{const L=window.lightpad; L.S.out.remote=role; L.S.out.bridgeOn=true; L.S.out.bridgeUrl='ws://localhost:8090/ws'; L.bridge.connect('ws://localhost:8090/ws');}"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pc = b.new_context(viewport={'width':1400,'height':900}).new_page(); ipad = b.new_context(viewport={'width':1024,'height':768}).new_page(); errs=[]
    for pg in (pc, ipad):
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    pc.evaluate("(()=>{const L=window.lightpad; L.S.out.w=2880; L.S.out.h=432; L.E.resize(2880,432)})()")
    pc.evaluate(setup, 'recv'); ipad.evaluate(setup, 'send'); ipad.wait_for_timeout(3000)
    print('ipad format:', ipad.evaluate("[window.lightpad.S.out.w, window.lightpad.S.out.h]"), 'wide layout:', ipad.evaluate("document.body.classList.contains('wide')"), errs)
    ipad.screenshot(path='/tmp/fmt_ipad.png'); b.close()

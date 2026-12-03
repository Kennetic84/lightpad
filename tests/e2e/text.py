from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width':1400,'height':900}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.clear(); localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    pg.wait_for_function("window.lightpad.E.programs.size >= 63", timeout=120000); print('errs', pg.evaluate("JSON.stringify(window.lightpad.E.errors)"))
    pg.evaluate("(()=>{const L=window.lightpad; L.S.layers.forEach(l=>l.fx=null); L.renderLayers();})()")
    pg.click('.fx[data-id=text]'); pg.click('.fx[data-id=text]'); pg.fill('#textIn', 'ODEOLOGY'); pg.click('#textForm .pri')
    pg.evaluate("window.lightpad.touches.inject(0,.5,.5,true)"); pg.wait_for_timeout(1500); pg.screenshot(path='/tmp/text.png')
    print(pg.evaluate("window.lightpad.S.text"), errs); b.close()

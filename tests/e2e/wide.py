from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width':1600,'height':950}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8090/#output'); pg.evaluate("localStorage.clear(); localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', state='attached', timeout=120000)
    pg.fill('[data-p="out.cw"]', '2880'); pg.fill('[data-p="out.ch"]', '432'); pg.press('[data-p="out.ch"]', 'Tab'); pg.wait_for_timeout(500)
    print('res', pg.evaluate("[window.lightpad.S.out.w, window.lightpad.S.out.h, window.lightpad.E.W, window.lightpad.E.H]"), pg.input_value('[data-p="out.res"]'))
    pg.evaluate("window.lightpad.showPage('play')"); pg.wait_for_timeout(300)
    pg.evaluate("(()=>{const L=window.lightpad; L.touches.inject(0,.2,.5,true); L.touches.inject(1,.6,.5,true); L.touches.inject(2,.85,.4,true)})()")
    pg.wait_for_timeout(6000); print('stage', pg.locator('#stage').bounding_box()); pg.screenshot(path='/tmp/wide.png'); print(errs); b.close()

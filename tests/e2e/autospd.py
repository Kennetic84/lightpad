from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width':1400,'height':900}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.clear(); localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    print(pg.inner_text('#autoSpd')); pg.click('#autoBtn')
    for name in ['Rolig','Medium','Vild','Meget rolig']:
        a = pg.evaluate("window.lightpad.touches.slots[6].rx"); pg.wait_for_timeout(1000); bb = pg.evaluate("window.lightpad.touches.slots[6].rx")
        print(pg.inner_text('#autoSpd'), 'moved/s', round(abs(bb-a),3)); pg.click('#autoSpd')
    print(errs); b.close()

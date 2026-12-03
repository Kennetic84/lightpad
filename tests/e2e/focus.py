from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width':1280,'height':800}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    h0 = pg.locator('#stage').bounding_box()['height']; pg.click('#focusBtn'); pg.wait_for_timeout(400); h1 = pg.locator('#stage').bounding_box()['height']
    print('stage height', round(h0), '->', round(h1), errs); pg.screenshot(path='/tmp/focus.png'); b.close()

from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width':1400,'height':900}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    pg.wait_for_function("window.lightpad.E.programs.size >= 62", timeout=120000)
    print('errors', pg.evaluate("JSON.stringify(window.lightpad.E.errors)"))
    with pg.expect_file_chooser() as fc:
        pg.click('.fx[data-id=media]')
    fc.value.set_files('/tmp/testimg.png'); pg.wait_for_timeout(800)
    pg.evaluate("window.lightpad.touches.inject(0,.5,.5,true)"); pg.wait_for_timeout(1500)
    pg.screenshot(path='/tmp/media.png')
    pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000); pg.evaluate("window.lightpad.touches.inject(0,.5,.5,true)"); pg.wait_for_timeout(1500)
    pg.screenshot(path='/tmp/media2.png'); print(errs); b.close()

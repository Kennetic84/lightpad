from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width':1400,'height':900}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8090/#output'); pg.evaluate("localStorage.clear(); localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', state='attached', timeout=120000)
    pg.select_option('[data-p="out.proto"]', 'sacn'); pg.wait_for_timeout(300)
    print('dest', pg.evaluate('window.lightpad.S.out.dest'), '|', pg.inner_text('#toast'))
    pg.evaluate("window.lightpad.showPage('patch')"); print(pg.inner_text('#pxSum')); pg.click('#sacnFix'); print('after fix', pg.evaluate('window.lightpad.S.patch.pixels.universe'), pg.inner_text('#pxSum'))
    pg.keyboard.press('?'); print('help open', pg.evaluate("!document.getElementById('help').hidden"), errs); b.close()

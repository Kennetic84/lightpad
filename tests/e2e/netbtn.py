from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width':1400,'height':900}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    pg.evaluate("window.lightpad.showPage('output')"); pg.check('[data-p="out.bridgeOn"]'); pg.wait_for_timeout(1500)
    print(pg.inner_text('#netBtns')); pg.click('[data-dest]'); pg.wait_for_timeout(300); print(pg.evaluate('window.lightpad.S.out.dest'), errs)
    pg.screenshot(path='/tmp/netbtn.png', full_page=True); b.close()

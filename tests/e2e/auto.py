from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width':1400,'height':900}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    pg.click('#autoBtn'); pg.wait_for_timeout(1500)
    print(pg.evaluate("window.lightpad.touches.slots.slice(6,9).map(s=>[s.down,+s.rx.toFixed(2)])"))
    pg.screenshot(path='/tmp/auto.png'); pg.click('#loopBtn'); pg.wait_for_timeout(200)
    print('auto off after loop:', pg.evaluate("document.getElementById('autoBtn').classList.contains('on')"), errs); b.close()

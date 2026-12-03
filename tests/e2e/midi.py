from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width':1300,'height':900}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    pg.evaluate("window.lightpad.showPage('input')"); pg.wait_for_timeout(300)
    pg.click('[data-learn=size]'); pg.wait_for_timeout(300)
    pg.evaluate("window.lightpad.midi.parse([0xB0, 21, 0], 'fake')")
    pg.evaluate("window.lightpad.midi.parse([0xB0, 21, 100], 'fake')"); pg.wait_for_timeout(200)
    print('size', round(pg.evaluate('window.lightpad.S.faders.size'),2), pg.evaluate('JSON.stringify(window.lightpad.S.midi.map)'))
    pg.click('[data-learn=blackout]'); pg.evaluate("window.lightpad.midi.parse([0x90, 36, 127], 'fake')")
    pg.evaluate("window.lightpad.midi.parse([0x90, 36, 127], 'fake')"); pg.wait_for_timeout(200)
    print('blackout on', pg.evaluate("document.getElementById('boBtn').classList.contains('on')"))
    pg.screenshot(path='/tmp/midi.png', full_page=False); print(errs); b.close()

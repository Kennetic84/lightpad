from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    ctx = b.new_context(viewport={'width':1280,'height':800}, has_touch=True); pg = ctx.new_page()
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    bx = pg.locator('#gl').bounding_box(); cdp = ctx.new_cdp_session(pg)
    pts = lambda dx: [{'x': bx['x']+bx['width']*f+dx, 'y': bx['y']+bx['height']*.5, 'id': i} for i,f in enumerate([.2,.5,.8])]
    cdp.send('Input.dispatchTouchEvent', {'type':'touchStart','touchPoints':pts(0)})
    for k in range(10):
        cdp.send('Input.dispatchTouchEvent', {'type':'touchMove','touchPoints':pts(k*8)}); pg.wait_for_timeout(30)
    pg.wait_for_timeout(300)
    print('down while touching:', pg.evaluate('window.lightpad.touches.count()'))
    pg.screenshot(path='/tmp/mt.png')
    cdp.send('Input.dispatchTouchEvent', {'type':'touchEnd','touchPoints':[]}); pg.wait_for_timeout(1500)
    print('after release:', pg.evaluate('window.lightpad.touches.count()'), 'max amt', pg.evaluate('Math.max(...window.lightpad.touches.slots.map(s=>s.amt))'))
    # fader touch drag
    f = pg.locator('.fader[data-k=size] .track').bounding_box()
    pg.mouse.move(f["x"]+20, f["y"]+f["height"]*.6); pg.mouse.down(); pg.mouse.move(f["x"]+20, f["y"]+f["height"]*.3, steps=5); pg.mouse.up(); pg.wait_for_timeout(200)
    print('size after tap near top:', round(pg.evaluate('window.lightpad.S.faders.size'),2), errs)
    b.close()

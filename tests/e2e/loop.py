import math
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width':1400,'height':900}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    pg.click('#loopBtn'); bx = pg.locator('#gl').bounding_box()
    pg.mouse.move(bx['x']+100, bx['y']+100); pg.mouse.down()
    for k in range(40):
        pg.mouse.move(bx['x']+bx['width']*(.5+.3*math.cos(k/6)), bx['y']+bx['height']*(.5+.3*math.sin(k/6))); pg.wait_for_timeout(60)
    pg.mouse.up(); pg.wait_for_timeout(1200)
    print('btn', pg.inner_text('#loopBtn'))
    pos=[]
    for k in range(4):
        pos.append(pg.evaluate("(()=>{const s=window.lightpad.touches.slots[6]; return [s.down, +s.rx.toFixed(2), +s.ry.toFixed(2)]})()")); pg.wait_for_timeout(250)
    print(pos, 'user down:', pg.evaluate('window.lightpad.touches.slots.slice(0,6).some(s=>s.down)'))
    pg.screenshot(path='/tmp/loop.png'); pg.click('#loopBtn'); pg.wait_for_timeout(200)
    print('after stop', pg.inner_text('#loopBtn'), pg.evaluate('window.lightpad.touches.slots[6].down'), errs)
    b.close()

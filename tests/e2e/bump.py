from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width':1400,'height':900}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    px = "(()=>{const c=document.createElement('canvas');c.width=4;c.height=4;const x=c.getContext('2d');x.drawImage(document.getElementById('gl'),0,0,4,4);return [...x.getImageData(1,1,1,1).data].slice(0,3)})()"
    print('idle', pg.evaluate(px))
    pg.keyboard.down('r'); pg.wait_for_timeout(300); print('white bump', pg.evaluate(px))
    pg.keyboard.up('r'); pg.keyboard.down('w'); pg.wait_for_timeout(300); print('mid bump', pg.evaluate(px)); pg.keyboard.up('w'); pg.wait_for_timeout(200); print('released', pg.evaluate(px), errs)
    pg.keyboard.down('e'); pg.wait_for_timeout(200); pg.screenshot(path='/tmp/bump.png'); b.close()

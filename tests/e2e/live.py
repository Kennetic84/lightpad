from playwright.sync_api import sync_playwright
px = "(()=>{const c=document.createElement('canvas');c.width=8;c.height=8;const x=c.getContext('2d');x.drawImage(document.getElementById('gl'),0,0,8,8);let s=0;const d=x.getImageData(0,0,8,8).data;for(let i=0;i<d.length;i+=4)s+=d[i]+d[i+1]+d[i+2];return s})()"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width':1400,'height':900}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.clear(); localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    pg.click('#scenes [data-i="2"]'); pg.evaluate("window.lightpad.touches.inject(0,.5,.5,true)"); pg.wait_for_timeout(4000)
    print('scene 3 thumb:', bool(pg.evaluate("window.lightpad.S.scenes[2].thumb")), pg.evaluate("document.querySelector('#scenes [data-i=\"2\"]').className"))
    pg.evaluate("window.lightpad.showPage('output')"); pg.wait_for_timeout(1000)
    lit = pg.evaluate("(()=>{let s=0; const d=window.lightpad.E.gridPixels; for(const v of d) s+=v; return s})()")
    pg.click('#liveBtn'); pg.wait_for_timeout(600)
    print('live btn:', pg.inner_text('#liveBtn'), '| stage still lit:', pg.evaluate(px) > 0, '| grid lit before:', lit > 0)
    pg.screenshot(path='/tmp/live.png'); print(errs); b.close()

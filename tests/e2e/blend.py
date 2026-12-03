from playwright.sync_api import sync_playwright
px = "(()=>{const c=document.createElement('canvas');c.width=16;c.height=9;const x=c.getContext('2d');x.drawImage(document.getElementById('gl'),0,0,16,9);return [...x.getImageData(8,4,1,1).data].slice(0,3)})()"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width':1400,'height':900}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.clear(); localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    for blend in ['add','screen','max','mask']:
        pg.evaluate("""(b)=>{const L=window.lightpad; L.S.faders.trails=0; L.S.layers.forEach(l=>l.fx=null); L.S.layers[0]={fx:'glow',opacity:1,blend:'add',on:true,hold:false};
          L.S.layers[1]={fx:'solid',opacity:1,blend:b,on:true,hold:false}; L.touches.inject(0,.5,.5,true);}""", blend)
        pg.wait_for_timeout(700); print(blend, pg.evaluate(px))
    print(errs, pg.evaluate("JSON.stringify(window.lightpad.E.errors)")); b.close()

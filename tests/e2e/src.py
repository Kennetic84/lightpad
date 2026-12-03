from playwright.sync_api import sync_playwright
px = "(()=>{const c=document.createElement('canvas');c.width=16;c.height=9;const x=c.getContext('2d');x.drawImage(document.getElementById('gl'),0,0,16,9);let s=0;const d=x.getImageData(0,0,16,9).data;for(let i=0;i<d.length;i+=4)s+=d[i]+d[i+1]+d[i+2];return s})()"
setup = """(role)=>{const L=window.lightpad; L.S.out.remote=role; L.S.out.bridgeOn=true; L.S.out.bridgeUrl='ws://localhost:8090/ws'; L.bridge.connect('ws://localhost:8090/ws'); L.renderLayers();}"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pc = b.new_context(viewport={'width':1400,'height':900}).new_page(); ipad = b.new_context(viewport={'width':1024,'height':768}).new_page(); errs=[]
    for pg in (pc, ipad):
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.clear(); localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    pc.evaluate(setup, 'recv'); ipad.evaluate(setup, 'send'); ipad.wait_for_timeout(1000)
    print('src button on ipad:', ipad.locator('.slot[data-i="0"] [data-a=src]').count())
    ipad.evaluate("(()=>{const L=window.lightpad; L.S.faders.trails=0; L.S.layers.forEach(l=>l.fx=null); L.S.layers[0]={fx:'glow',opacity:1,blend:'add',on:true,hold:false,src:'remote'}; L.renderLayers();})()")
    pc.evaluate("window.lightpad.S.faders.trails=0; window.lightpad.touches.inject(0,.5,.5,true)")  # PC finger only
    pc.wait_for_timeout(2500)
    print('PC layer src:', pc.evaluate("window.lightpad.S.layers[0].src"), '| lit with only PC finger (layer=IPAD):', pc.evaluate(px))
    ipad.evaluate("window.lightpad.touches.inject(0,.3,.5,true)"); pc.wait_for_timeout(2000)
    print('slot5 remote:', pc.evaluate("window.lightpad.touches.slots[5].remote"), '| lit with iPad finger:', pc.evaluate(px))
    ipad.evaluate("(()=>{const L=window.lightpad; L.S.layers[0].src='local'; L.touches.slots[0].down=false})()"); pc.wait_for_timeout(2500)
    print('layer=PC, only PC finger:', pc.evaluate(px), errs); b.close()

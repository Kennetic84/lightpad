from playwright.sync_api import sync_playwright
px = "(()=>{const c=document.createElement('canvas');c.width=8;c.height=8;const x=c.getContext('2d');x.drawImage(document.getElementById('gl'),0,0,8,8);let s=0;const d=x.getImageData(0,0,8,8).data;for(let i=0;i<d.length;i+=4)s+=d[i]+d[i+1]+d[i+2];return s})()"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    ctx = b.new_context(viewport={'width':1280,'height':720}); A = ctx.new_page(); errs=[]
    A.on('pageerror', lambda e: errs.append('A '+str(e)))
    A.goto('http://localhost:8090/'); A.evaluate("localStorage.setItem('lightpad.helped','1'); localStorage.setItem('lightpad.v1', JSON.stringify({out:{bridgeOn:true,bridgeUrl:'ws://localhost:8090/ws',dest:'127.0.0.1'}}))"); A.reload(); A.wait_for_selector('#loading.off', timeout=120000)
    B = ctx.new_page(); B.on('pageerror', lambda e: errs.append('B '+str(e)))
    B.goto('http://localhost:8090/?output'); B.wait_for_selector('#loading.off', timeout=120000); B.wait_for_timeout(1500)
    print('B idle', B.evaluate(px), 'status', B.evaluate('window.lightpad.bridge.status'), A.evaluate('window.lightpad.bridge.status'))
    A.evaluate("window.lightpad.touches.inject(0,.5,.5,true)"); B.wait_for_timeout(1500)
    print('B with touch in A', B.evaluate(px))
    B.screenshot(path='/tmp/outonly.png'); print(errs); b.close()

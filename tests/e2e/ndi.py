import json, sys
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width':1400,'height':900}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.clear(); localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    pg.evaluate("window.lightpad.showPage('output')")
    pg.fill('[data-p="out.bridgeUrl"]', 'ws://localhost:8090/ws'); pg.check('[data-p="out.bridgeOn"]'); pg.wait_for_timeout(800)
    pg.select_option('[data-p="out.ndi.res"]', '640x360')
    pg.check('[data-p="out.ndi.on"]')
    # solid red-ish palette so BGRA order can be checked: MID colour pure red
    pg.evaluate("(()=>{const L=window.lightpad; L.S.palFade=0; L.setPalette(['#ff0000','#ff0000','#ff0000'],-1); L.S.layers.forEach(l=>l.fx=null); L.S.layers[0]={fx:'solid',opacity:1,blend:'add',on:true,hold:false}; L.touches.inject(0,.5,.5,true);})()")
    pg.wait_for_timeout(3000)
    if len(sys.argv)>1: pg.evaluate('window.lightpad.S.out.test=true'); pg.wait_for_timeout(3000)
    print('status:', pg.inner_text('#ndiStat'))
    st = pg.evaluate("""new Promise(r=>{const L=window.lightpad; const old=L.bridge.onNdi; L.bridge.onNdi=m=>{old(m); if(m.t==='ndistat'){r(JSON.stringify(m))}}; L.bridge.json({t:'ndistat'});})""")
    print('ndistat:', st, errs); b.close()

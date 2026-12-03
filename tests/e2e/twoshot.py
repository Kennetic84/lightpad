import base64, io
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width':1400,'height':900}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.clear(); localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    pg.wait_for_function("window.lightpad.E.programs.size >= 84", timeout=180000)
    print('errors', pg.evaluate("JSON.stringify(window.lightpad.E.errors)")[:800])
    pg.evaluate("(()=>{const L=window.lightpad; L.S.out.w=960; L.S.out.h=540; L.E.resize(960,540); L.S.faders.trails=0; L.S.layers.forEach(l=>l.fx=null); L.renderLayers();})()")
    snap = lambda: Image.open(io.BytesIO(base64.b64decode(pg.evaluate("document.getElementById('gl').toDataURL('image/png')").split(',')[1]))).convert('RGB').resize((320,180))
    rows=[]
    for fid in ['nova','riser','storm','shapes']:
        pg.evaluate(f"(()=>{{const L=window.lightpad; L.S.layers[0]={{fx:'{fid}',opacity:1,blend:'add',on:true,hold:false}}; L.renderLayers(); L.touches.inject(0,.4,.45,true); L.touches.inject(1,.7,.5,true);}})()")
        pg.wait_for_timeout(1800); a = snap()
        pg.evaluate("(()=>{const L=window.lightpad; L.touches.inject(0,.4,.45,false); L.touches.inject(1,.7,.5,false);})()")
        pg.wait_for_timeout(250); bb = snap(); pg.wait_for_timeout(700); cc = snap(); pg.wait_for_timeout(1500)
        rows.append((fid, [a, bb, cc]))
    sheet = Image.new('RGB', (3*324, len(rows)*200), (20,20,20)); dr = ImageDraw.Draw(sheet)
    for r,(n,ims) in enumerate(rows):
        for k,im in enumerate(ims): sheet.paste(im,(k*324+2, r*200+2)); dr.text((k*324+6, r*200+184), f"{n}  {['hold','slip +0.25s','slip +1s'][k]}", fill=(255,255,255))
    sheet.save('/tmp/twoshot.png'); print(errs); b.close()

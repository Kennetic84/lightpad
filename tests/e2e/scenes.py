import base64, io
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width':1400,'height':900}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.clear(); localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    pg.evaluate("(()=>{const L=window.lightpad; L.S.out.w=640; L.S.out.h=360; L.E.resize(640,360); L.S.palFade=0})()")
    tiles=[]
    for i in range(8):
        pg.click(f'#scenes button[data-i="{i}"]')
        pg.evaluate("(()=>{const L=window.lightpad; L.touches.inject(0,.3,.45,true); L.touches.inject(1,.62,.6,true); L.touches.inject(2,.75,.3,true);})()")
        for k in range(15):
            pg.evaluate(f"window.lightpad.touches.inject(0,.3+{k}*.01,.45,true)"); pg.wait_for_timeout(60)
        d = pg.evaluate("document.getElementById('gl').toDataURL('image/png')")
        tiles.append((pg.inner_text('#toast'), Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGB').resize((400,225))))
    sheet = Image.new('RGB',(4*404, 2*250),(20,20,20)); dr=ImageDraw.Draw(sheet)
    for i,(n,im) in enumerate(tiles): x,y=(i%4)*404,(i//4)*250; sheet.paste(im,(x+2,y+2)); dr.text((x+6,y+232),n,fill=(255,255,255))
    sheet.save('/tmp/scenes.png'); print(errs); b.close()

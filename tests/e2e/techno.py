# Techno effects with NO fingers: must light up by themselves
import base64, io, math
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width':1400,'height':900}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.clear(); localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    pg.wait_for_function("window.lightpad.E.programs.size >= 80", timeout=180000)
    print('errors', pg.evaluate("JSON.stringify(window.lightpad.E.errors)")[:600])
    ids = pg.evaluate("[...document.querySelectorAll('.fx[data-cat=techno]')].map(b=>b.dataset.id)")
    pg.evaluate("(()=>{const L=window.lightpad; L.S.out.w=1440; L.S.out.h=216; L.E.resize(1440,216); L.S.faders.trails=0; L.S.layers.forEach(l=>l.fx=null); L.S.sel=0; L.renderLayers();})()")
    tiles=[]
    for fid in ids:
        pg.evaluate(f"(()=>{{const L=window.lightpad; L.S.layers[0]={{fx:'{fid}',opacity:1,blend:'add',on:true,hold:false}}; L.renderLayers();}})()")
        pg.wait_for_timeout(900)
        d = pg.evaluate("document.getElementById('gl').toDataURL('image/png')")
        tiles.append((fid + ' / ' + pg.inner_text('.fader[data-k=density] label'), Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGB').resize((720,108))))
    sheet = Image.new('RGB', (2*724, math.ceil(len(tiles)/2)*130), (20,20,20)); dr = ImageDraw.Draw(sheet)
    for i,(n,im) in enumerate(tiles): x,y=(i%2)*724,(i//2)*130; sheet.paste(im,(x+2,y+2)); dr.text((x+6,y+113), n, fill=(255,255,255))
    sheet.save('/tmp/techno.png'); print(errs); b.close()

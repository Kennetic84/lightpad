import sys, json, base64, io, math
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
url = 'http://localhost:8090/'
only = sys.argv[1].split(',') if len(sys.argv) > 1 and sys.argv[1] else None
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1400, 'height': 900})
    logs = []
    pg.on('pageerror', lambda e: logs.append(f'PAGEERROR: {e}'))
    pg.goto(url); pg.wait_for_selector('#loading.off', timeout=120000)
    ids = pg.evaluate("(()=>{const {S}=window.lightpad; return [...document.querySelectorAll('.fx')].map(b=>b.dataset.id)})()")
    if only: ids = [i for i in ids if i in only]
    pg.evaluate("""(()=>{const L=window.lightpad; L.S.out.w=640; L.S.out.h=360; L.E.resize(640,360);
      L.S.layers.forEach((l,i)=>{l.fx=null}); L.S.faders.trails=0; L.renderLayers();
      L.touches.inject(0,.3,.45,true); L.touches.inject(1,.62,.6,true); L.touches.inject(2,.75,.3,true);})()""")
    tiles = []
    for fid in ids:
        pg.evaluate(f"(()=>{{const L=window.lightpad; L.S.layers[0]={{fx:'{fid}',opacity:1,blend:'add',on:true,hold:false}};}})()")
        # move touches a bit for velocity
        for k in range(12):
            pg.evaluate(f"(()=>{{const L=window.lightpad; L.touches.slots[0].vx=.4; L.touches.inject(0,.3+{k}*.006,.45+Math.sin({k}/3)*.02,true);}})()")
            pg.wait_for_timeout(40)
        d = pg.evaluate("document.getElementById('gl').toDataURL('image/png')")
        im = Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('RGB').resize((320,180))
        tiles.append((fid, im))
    cols = 6; rows = math.ceil(len(tiles)/cols)
    sheet = Image.new('RGB', (cols*324, rows*200), (20,20,20))
    dr = ImageDraw.Draw(sheet)
    for i,(fid,im) in enumerate(tiles):
        x,y = (i%cols)*324, (i//cols)*200
        sheet.paste(im,(x+2,y+2)); dr.text((x+6,y+184), fid, fill=(255,255,255))
    sheet.save('/tmp/fxsheet.png')
    print(len(tiles), 'effects', logs)
    b.close()

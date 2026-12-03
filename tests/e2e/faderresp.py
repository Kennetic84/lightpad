# For each effect: does Size / Flow / Density / Heat actually change the picture?
import base64, io, json
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops, ImageStat
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width':1200,'height':800})
    pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    pg.wait_for_function("window.lightpad.E.programs.size >= 60", timeout=120000)
    ids = pg.evaluate("[...document.querySelectorAll('.fx')].map(b=>b.dataset.id).filter(i=>i!=='fluid'&&i!=='particles')")
    out = {}
    for fid in ids:
        r = {}
        for fk in ['size','flow','density']:
            imgs = []
            for v in (.1, .9):
                d = pg.evaluate("""([fid,fk,v])=>{const L=window.lightpad; const arr=new Float32Array(40), vel=new Float32Array(20);
                  [[.3,.4],[.62,.6],[.75,.3]].forEach(([x,y],i)=>{arr[i*4]=x;arr[i*4+1]=y;arr[i*4+2]=1;arr[i*4+3]=1;vel[i*2]=.5});
                  const f={master:1,size:.4,heat:.5,trails:0,flow:.5,speed:.45,density:.5}; f[fk]=v;
                  return L.E.thumb(fid,{time:3.3,dt:1/60,beat:.12,bar:.3,bpm:124,beatCount:7,touchArr:arr,velArr:vel,palette:[[.23,.01,0],[1,.24,0],[1,.82,.48]],faders:f});}""", [fid, fk, v])
                if d is None: print("NULL", fid, pg.evaluate("JSON.stringify(window.lightpad.E.errors)")[:800]); break
            imgs.append(Image.open(io.BytesIO(base64.b64decode(d.split(',')[1]))).convert('L'))
            if len(imgs) < 2: continue
            r[fk] = round(ImageStat.Stat(ImageChops.difference(*imgs)).mean[0], 1)
        out[fid] = r
    weak = {k: [f for f,v in out[k].items() if v < 1.5] for k in out}
    print(json.dumps({k:v for k,v in weak.items() if v}))
    b.close()

import sys
from playwright.sync_api import sync_playwright
W,H = (int(x) for x in sys.argv[1].split('x')); tag = sys.argv[2]; pages = sys.argv[3].split(',')
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    ctx = b.new_context(viewport={'width':W,'height':H}, device_scale_factor=1, has_touch=True, is_mobile=W<800)
    pg = ctx.new_page(); logs=[]
    pg.on('pageerror', lambda e: logs.append(str(e)))
    pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    pg.evaluate("window.lightpad.touches.inject(0,.4,.5,true); window.lightpad.touches.inject(1,.7,.4,true)")
    for name in pages:
        pg.evaluate(f"window.lightpad.showPage('{name}')"); pg.wait_for_timeout(int(sys.argv[4]) if len(sys.argv)>4 else 600)
        pg.screenshot(path=f'/tmp/p_{tag}_{name}.png', full_page=(W<800))
    print('errors', logs)
    b.close()

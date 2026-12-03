import sys, json, time
from playwright.sync_api import sync_playwright
url = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8090/'
out = sys.argv[2] if len(sys.argv) > 2 else '/tmp/shot'
W, H = (int(x) for x in (sys.argv[3] if len(sys.argv) > 3 else '1600x1000').split('x'))
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': W, 'height': H})
    logs = []
    pg.on('console', lambda m: logs.append(f'{m.type}: {m.text}'))
    pg.on('pageerror', lambda e: logs.append(f'PAGEERROR: {e}'))
    pg.goto(url)
    pg.wait_for_function('window.lightpad', timeout=20000)
    pg.wait_for_selector('#loading.off', timeout=120000)
    info = pg.evaluate('({errors: window.lightpad.E.errors, float: window.lightpad.E.floatOK})')
    print('engine', json.dumps(info)[:3000])
    box = pg.locator('#gl').bounding_box()
    pg.mouse.move(box['x']+box['width']*.3, box['y']+box['height']*.5); pg.mouse.down()
    for i in range(30):
        pg.mouse.move(box['x']+box['width']*(.3+i*.012), box['y']+box['height']*(.5+0.2*__import__('math').sin(i/5)))
        pg.wait_for_timeout(30)
    pg.screenshot(path=out+'_play.png')
    pg.mouse.up()
    print('\n'.join(logs[:40]))
    b.close()

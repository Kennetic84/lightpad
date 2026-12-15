# New Year countdown: wide format, rehearsal at a few clock times → /tmp/ny_*.png
import sys
from playwright.sync_api import sync_playwright
url = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8090/'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 1600, 'height': 950}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.goto(url); pg.evaluate("localStorage.clear(); localStorage.setItem('lightpad.helped','1')"); pg.reload()
    pg.wait_for_selector('#loading.off', state='attached', timeout=120000)
    pg.evaluate("""(()=>{ const L = window.lightpad; L.setResolution(1440, 216); L.S.latch = false;
      L.S.layers.forEach((l, i) => { L.S.layers[i] = { fx: null, opacity: 1, blend: 'add', on: true, hold: false }; });
      L.S.layers[0] = { fx: 'newyear', opacity: 1, blend: 'add', on: true, hold: false, f: { size: .4, heat: .5, trails: 0, flow: .5, speed: .45, density: .5 } }; L.S.sel = 0; L.renderLayers(); L.renderFxGrid(); })()""")
    print('compile error:', pg.evaluate("window.lightpad.E.errors['newyear'] || 'none'"))
    for name, t, wait in [('clock', '22:15:00', 1500), ('min', '23:58:30', 1500), ('last10', '23:59:52', 1300), ('last3', '23:59:57', 2200), ('bang', '23:59:59', 1400), ('salvo', '23:59:59', 2600), ('fw', '23:59:59', 4600), ('hny', '23:59:59', 9000)]:
        pg.evaluate(f"window.lightpad.startRehearsal('{t}')"); pg.wait_for_timeout(wait)
        pg.locator('#gl').screenshot(path=f'/tmp/ny_{name}.png')
        print(name, pg.evaluate("window.lightpad.E.cdStr"))
    pg.evaluate("window.lightpad.setCdOffset(0)")
    print('layer name:', pg.locator('#layers .slot.sel .sl-name').inner_text())
    print('errors:', errs[:10]); b.close()

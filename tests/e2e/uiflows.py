from playwright.sync_api import sync_playwright
ok = lambda name, cond: print(('OK  ' if cond else 'FAIL'), name)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width':1400,'height':900}); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8090/'); pg.evaluate("localStorage.clear(); localStorage.setItem('lightpad.helped','1')"); pg.reload(); pg.wait_for_selector('#loading.off', timeout=120000)
    S = lambda expr: pg.evaluate(f"window.lightpad.S.{expr}")
    # layers
    pg.click('.slot[data-i="2"] .sl-name'); ok('select empty layer', S('sel') == 2)
    pg.click('.fx[data-id=fire]'); ok('assign effect', S('layers[2].fx') == 'fire')
    pg.click('.slot[data-i="2"] [data-a=blend]'); ok('blend cycles', S('layers[2].blend') == 'screen')
    pg.click('.slot[data-i="2"] [data-a=hold]'); ok('hold toggles', S('layers[2].hold') == True)
    pg.click('.slot[data-i="2"] [data-a=on]'); ok('on toggles', S('layers[2].on') == False)
    bx = pg.locator('.slot[data-i="2"] .sl-op').bounding_box(); pg.mouse.click(bx['x'] + bx['width'] * .25, bx['y'] + 5); ok('opacity drag', abs(S('layers[2].opacity') - .25) < .05)
    pg.click('.slot[data-i="2"] .sl-name', click_count=2); ok('double-tap clears', S('layers[2].fx') is None)
    pg.click('#cats [data-c=beat]'); ok('category filter', pg.locator('.fx').count() == pg.locator('.fx[data-cat=beat]').count())
    pg.click('#cats [data-c=all]')
    # mirror / latch
    pg.click('#mirror [data-m="4"]'); ok('mirror kaleido', S('mirror') == 4); pg.click('#mirror [data-m="0"]')
    pg.click('#latchBtn'); ok('latch on', S('latch') == True); pg.click('#latchBtn')
    # scenes save/recall
    pg.click('.fx[data-id=glow]'); pg.click('#scenes .store'); pg.click('#scenes [data-i="7"]'); ok('scene saved', S('scenes[7].layers[2].fx') == 'glow' or S('scenes[7].layers[0].fx') == 'glow')
    pg.click('#scenes [data-i="0"]'); ok('scene recall', S('layers[1].fx') == 'halo')
    # colour page
    pg.click('#tabs [data-page=colour]'); pg.click('.palbtn[data-i="3"]'); ok('palette pick', S('palIdx') == 3)
    pg.click('#palRev'); ok('palette reverse', S('palette[0]') == '#e8ff8a')
    pg.click('#palSave'); n = S('customPals.length'); ok('palette saved', n == 1)
    pg.click('.palbtn .del'); ok('palette delete', S('customPals.length') == 0)
    pg.fill('.pcol[data-i="1"] [data-c=hex]', '#123456'); ok('hex edit', S('palette[1]') == '#123456')
    # output page
    pg.click('#tabs [data-page=output]'); pg.select_option('[data-p="out.res"]', '960x540'); ok('resolution', S('out.w') == 960 and pg.evaluate('window.lightpad.E.W') == 960)
    pg.select_option('[data-p="out.gridPreset"]', '16x9'); ok('grid preset', pg.evaluate('window.lightpad.E.gridSize.join()') == '16,9')
    pg.check('[data-p="out.test"]'); pg.wait_for_timeout(300); ok('test pattern', S('out.test') == True); pg.uncheck('[data-p="out.test"]')
    # persistence
    pg.wait_for_timeout(500); pg.reload(); pg.wait_for_selector('#loading.off', state='attached', timeout=120000)
    ok('persisted res', S('out.w') == 960); ok('persisted palette', S('palette[1]') == '#123456')
    print('errors', errs); b.close()

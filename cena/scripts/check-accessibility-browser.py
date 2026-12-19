"""Check keyboard paths, touch sizes and chart equivalents on a narrow screen."""
import os
import re
import shutil
import subprocess
import tempfile
import time

from playwright.sync_api import expect, sync_playwright

with tempfile.TemporaryDirectory(prefix='cena-accessibility-') as directory:
    server = subprocess.Popen(
        ['node', 'server/index.mjs'], env=dict(os.environ, DATA_DIR=directory, PORT='3108'),
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    try:
        time.sleep(1)
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(
                executable_path=shutil.which('google-chrome') or shutil.which('chromium'),
                args=['--no-sandbox'],
            )
            page = browser.new_page(viewport={'width': 320, 'height': 740}, reduced_motion='reduce')
            page.add_init_script('''
              localStorage.setItem('cena.connection.v1', JSON.stringify({apiBase:'local'}));
              localStorage.setItem('cena.local.items.v1', JSON.stringify([
                {id:'tt1335975',type:'movie',name:'47 Ronin',year:'2013',status:'watchlist'}
              ]));
              localStorage.setItem('cena.story.notes.v1', JSON.stringify({'movie:tt1335975':{rating:'8,53'}}));
              window.CenaAndroid = {
                appVersion: () => '0.28.35', historyState: () => {},
                ready: () => queueMicrotask(() => window.CenaHistoryResult({
                  scope:'test',connected:true,coverage:'partial',timezone:'America/Sao_Paulo',
                  totals:{plays:3,movies:1,episodes:2,estimatedMinutes:357,timedPlays:3},
                  years:[{year:2026,plays:3}],media:[]
                })),
                historyRows:(id) => queueMicrotask(() => window.CenaHistoryRows({
                  requestId:id,scope:'test',rows:[],page:1,total:0
                }))
              };
            ''')
            page.route('https://**/*', lambda route: route.fulfill(content_type='application/json', body='{}'))
            page.goto('http://127.0.0.1:3108', wait_until='domcontentloaded')
            # Logo contract: loop by default, still only in reduced-motion
            # (this page runs with reduced_motion='reduce'), brand-mark.png
            # is the <img> fallback — so src is the fallback and the
            # actually-selected source (currentSrc) is the still.
            expect(page.locator('.brand-triangle img')).to_have_attribute('src', 'brand-mark.png')
            page.wait_for_function("document.querySelector('.brand-triangle img').currentSrc.endsWith('/brand-still.webp')")
            page.locator('nav [data-tab="library"]').click()
            expect(page.locator('#library-grid .grid')).to_have_css('grid-template-columns', re.compile(r'^\d+(?:\.\d+)?px \d+(?:\.\d+)?px$'))
            expect(page.get_by_role('heading', name='Minha lista', exact=True)).to_be_focused()
            page.locator('.poster-card[data-id="tt1335975"]').click()
            dialog = page.get_by_role('dialog', name='47 Ronin')
            expect(dialog).to_be_visible()
            for control in (page.locator('#profile-shortcut'), dialog.get_by_role('button', name='Fechar')):
                box = control.bounding_box()
                assert box['width'] >= 44 and box['height'] >= 44, box
            page.keyboard.press('Escape')
            expect(page.locator('.poster-card[data-id="tt1335975"]')).to_be_focused()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            page.locator('nav [data-tab="profile"]').click()
            stats = page.locator('#history-stats-tab')
            stats.focus()
            page.keyboard.press('ArrowRight')
            history = page.locator('#history-tab')
            expect(history).to_be_focused()
            expect(history).to_have_attribute('aria-selected', 'true')
            expect(stats).to_have_attribute('tabindex', '-1')
            expect(page.locator('#profile-section')).to_have_attribute('aria-labelledby', 'history-tab')
            page.keyboard.press('Home')
            expect(stats).to_be_focused()
            overview = page.locator('#stats-tab-overview')
            overview.focus()
            page.keyboard.press('ArrowRight')
            movies = page.locator('#stats-tab-movies')
            expect(movies).to_be_focused()
            expect(page.locator('#stats-section')).to_have_attribute('aria-labelledby', 'stats-tab-movies')
            page.keyboard.press('End')
            expect(page.locator('#stats-tab-platforms')).to_be_focused()
            page.keyboard.press('ArrowLeft')
            expect(page.locator('#stats-tab-ratings')).to_be_focused()
            chart = page.get_by_role('region', name='Distribuição das notas')
            expect(chart.get_by_role('list')).to_contain_text('Nota 9 — 1 avaliação')
            expect(chart.locator('.profile-bars')).to_have_attribute('aria-hidden', 'true')
            page.emulate_media(forced_colors='active')
            assert page.locator('#stats-tab-ratings').evaluate(
                '(node) => getComputedStyle(node).outlineWidth === "3px"'
            )
            page.set_viewport_size({'width': 820, 'height': 400})
            page.locator('nav [data-tab="home"]').click()
            assert page.locator('#home-capture').bounding_box()['height'] < 300
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            web = browser.new_page()
            web.route('https://**/*', lambda route: route.fulfill(content_type='application/json', body='{}'))
            web.goto('http://127.0.0.1:3108', wait_until='domcontentloaded')
            version = web.request.get('http://127.0.0.1:3108/version.json').json()['name']
            expect(web.locator('#app-version')).to_have_text('v' + version)
            browser.close()
        print('Área de toque, foco, abas por setas, nomes acessíveis e dados dos gráficos verificados.')
    finally:
        server.terminate()
        server.wait()

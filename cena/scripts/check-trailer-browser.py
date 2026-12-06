"""Check the synopsis and trailer links with simulated catalogue responses."""
import json
import os
import shutil
import subprocess
import tempfile
import time

from playwright.sync_api import expect, sync_playwright

VIDEO_ID = 'abcdEF_12-X'
TITLES = [
    {'id': 'tt1335975', 'type': 'movie', 'name': '47 Ronin', 'year': '2013'},
    {'id': 'tt0944947', 'type': 'series', 'name': 'Game of Thrones', 'year': '2011'},
]

with tempfile.TemporaryDirectory(prefix='cena-trailer-') as data_dir:
    server = subprocess.Popen(
        ['node', 'server/index.mjs'], env=dict(os.environ, DATA_DIR=data_dir),
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    try:
        time.sleep(1)
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(
                executable_path=shutil.which('google-chrome') or shutil.which('chromium'),
                args=['--no-sandbox'],
            )
            for android in (True, False):
                page = browser.new_page(viewport={'width': 340, 'height': 740})
                page.set_default_timeout(8000)
                page.add_init_script(
                    'localStorage.setItem("cena.connection.v1", JSON.stringify({apiBase:"local"}));'
                    'localStorage.setItem("cena.local.items.v1", JSON.stringify('
                    + json.dumps([{**title, 'status': 'watchlist'} for title in TITLES])
                    + '));'
                    + ('window.CenaAndroid={ready:()=>{},appVersion:()=>"0.28.35"};' if android else '')
                )

                def serve(route):
                    url = route.request.url
                    for title in TITLES:
                        if f'/meta/{title["type"]}/{title["id"]}.json' in url:
                            meta = {**title, 'description': 'Uma história do catálogo. ' * 50}
                            if title['type'] == 'movie':
                                meta['trailerStreams'] = [{'ytId': VIDEO_ID}]
                            return route.fulfill(json={'meta': meta})
                    if 'www.youtube.com/' in url:
                        return route.fulfill(body='YouTube simulado')
                    return route.fulfill(json={})

                page.context.route('https://**/*', serve)
                page.goto('http://127.0.0.1:3000', wait_until='domcontentloaded')
                page.locator('nav [data-tab="library"]').click()
                page.get_by_role('button', name='47 Ronin', exact=False).first.click()
                trailer = page.locator('#trailer-link')
                expect(trailer).to_have_attribute('href', f'https://www.youtube.com/watch?v={VIDEO_ID}')
                expect(trailer).to_have_attribute('target', '_self' if android else '_blank')
                expect(page.locator('#trailer-search')).to_be_visible()
                expand = page.locator('#synopsis-expand')
                expand.click()
                expect(expand).to_have_attribute('aria-expanded', 'true')
                assert page.locator('.detail-summary').evaluate('(node) => node.scrollWidth <= node.clientWidth')

                page.locator('#detail .close').click()
                page.get_by_role('button', name='Game of Thrones', exact=False).first.click()
                expect(page.locator('#detail-loading')).to_be_empty()
                expect(trailer).to_contain_text('Buscar trailer')
                expect(trailer).to_have_attribute('href', 'https://www.youtube.com/results?search_query=Game%20of%20Thrones%202011%20s%C3%A9rie%20trailer%20oficial')
                expect(page.locator('#trailer-search')).to_be_hidden()
                if android:
                    with page.expect_navigation(url='https://www.youtube.com/results?*'):
                        trailer.click()
                else:
                    with page.expect_popup() as popup:
                        trailer.click()
                    popup.value.wait_for_url('https://www.youtube.com/results?*')
                page.close()
            browser.close()
        print('Sinopse e links de trailer validados em viewport móvel, com e sem ponte Android.')
    finally:
        server.terminate()
        server.wait()

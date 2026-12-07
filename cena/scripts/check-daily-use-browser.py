"""Regression coverage for connection status, search recovery and capture navigation."""
import os
import shutil
import subprocess
import tempfile
import time
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

ORIGIN = 'http://127.0.0.1:3107'
TITLE = {'id': 'tt1335975', 'type': 'movie', 'name': '47 Ronin', 'year': '2013', 'description': 'Texto original.'}
SERIES = {**TITLE, 'name': 'Título de série', 'type': 'series'}

with tempfile.TemporaryDirectory(prefix='cena-daily-') as directory:
    server = subprocess.Popen(
        ['node', 'server/index.mjs'], env=dict(os.environ, DATA_DIR=directory, PORT='3107'),
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    try:
        time.sleep(1)
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(
                executable_path=shutil.which('google-chrome') or shutil.which('chromium'), args=['--no-sandbox'],
            )
            page = browser.new_page(viewport={'width': 390, 'height': 840})
            attempts = []

            def api(route):
                url = urlsplit(route.request.url)
                if url.path == '/api/config':
                    return route.fulfill(json={'searchMode': 'sample'})
                if url.path == '/api/search':
                    query = parse_qs(url.query)['q'][0]
                    attempts.append(query)
                    if len(attempts) == 1:
                        return route.fulfill(status=502, content_type='text/html', body='<html>Bad gateway</html>')
                    return route.fulfill(json={'items': [TITLE, SERIES], 'mode': 'sample'})
                return route.fulfill(json={'items': []})

            page.route(ORIGIN + '/api/**', api)
            page.route('https://**/*', lambda route: route.fulfill(json={}))
            page.goto(ORIGIN, wait_until='domcontentloaded')
            page.locator('nav [data-tab="library"]').click()
            expect(page.locator('[data-search-preview]')).to_be_visible()
            page.locator('#query').fill('47 Ronin')
            expect(page.locator('#search-results [role=alert]')).to_contain_text('servidor')
            page.locator('[data-retry-search]').click()
            card = page.locator('#result-grid [data-type="series"]')
            page.evaluate('window.CenaAndroid = {translateCatalogSynopsis: id => { window.translationId = id; }}')
            card.click()
            expect(page.locator('#detail h2')).to_have_text(SERIES['name'])
            expect(page.locator('#synopsis-cancel')).to_be_visible()
            expect(page.locator('#detail-synopsis')).to_have_text(TITLE['description'])
            page.locator('#synopsis-cancel').click()
            page.evaluate("window.CenaSynopsisTranslation({requestId:window.translationId,status:'translated',synopsis:'Texto traduzido.'})")
            expect(page.locator('#detail-synopsis')).to_have_text(TITLE['description'])
            page.locator('#synopsis-retry').click()
            expect(page.locator('#detail-synopsis')).to_have_text('Texto traduzido.')
            page.locator('#detail .close').click()
            expect(card).to_be_focused()
            assert attempts == ['47 Ronin', '47 Ronin']

            page.context.set_offline(True)
            expect(page.locator('#connection-notice')).to_be_visible()
            page.context.set_offline(False)
            expect(page.locator('#connection-notice')).to_be_hidden()

            page.locator('nav [data-tab="scan"]').click()
            page.locator('#photo-input').set_input_files(
                {'name': 'cover.png', 'mimeType': 'image/png',
                 'buffer': bytes.fromhex('89504e470d0a1a0a0000000049454e44ae426082')}
            )
            expect(page.locator('.scan-frame img')).to_be_visible()
            page.locator('#scan-query').fill('47 Ronin')
            expect(page.locator('#result-grid .poster-card')).to_have_count(2)
            page.locator('nav [data-tab="home"]').click()
            page.locator('nav [data-tab="scan"]').click()
            expect(page.locator('.scan-frame img')).to_be_visible()
            expect(page.locator('#scan-query')).to_have_value('47 Ronin')
            expect(page.locator('#result-grid .poster-card')).to_have_count(2)

            page.locator('nav [data-tab="profile"]').click()
            page.locator('#history-tab').click()
            page.locator('nav [data-tab="home"]').click()
            page.locator('nav [data-tab="profile"]').click()
            expect(page.locator('#history-tab')).to_have_attribute('aria-selected', 'true')
            browser.close()
        print('Busca, retry, identidade dos cards, foco, conexão, tradução, captura e Histórico verificados.')
    finally:
        server.terminate()
        server.wait()

"""Exercise initial retry and explicit list mutations in the synopsis."""
import os
import shutil
import subprocess
import tempfile
import time

from playwright.sync_api import expect, sync_playwright

TITLE = {'id': 'tt1335975', 'type': 'movie', 'name': '47 Ronin', 'year': '2013', 'status': 'watched'}
ORIGIN = 'http://127.0.0.1:3106'

with tempfile.TemporaryDirectory(prefix='cena-recovery-') as directory:
    server = subprocess.Popen(
        ['node', 'server/index.mjs'], env=dict(os.environ, DATA_DIR=directory, PORT='3106'),
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    try:
        time.sleep(1)
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(
                executable_path=shutil.which('google-chrome') or shutil.which('chromium'),
                args=['--no-sandbox'],
            )
            page = browser.new_page(viewport={'width': 390, 'height': 840})
            page.set_default_timeout(8000)
            page.add_init_script('localStorage.setItem("cena.connection.v1", JSON.stringify({apiBase:location.origin,id:"demo",writeToken:"test"}));')
            state = {'config_attempts': 0, 'removals': 0, 'items': [TITLE]}

            def api(route):
                url = route.request.url
                if url.endswith('/config'):
                    state['config_attempts'] += 1
                    if state['config_attempts'] <= 2:
                        return route.fulfill(status=503, body='Serviço indisponível')
                    return route.fulfill(content_type="application/json", body="{}")
                if route.request.method == 'PUT':
                    state['items'] = [route.request.post_data_json]
                if route.request.method == 'DELETE':
                    state['removals'] += 1
                    state['items'] = []
                return route.fulfill(json={'id': 'demo', 'writeToken': 'test', 'items': state['items']})

            page.route(ORIGIN + '/api/**', api)
            page.route('https://**/*', lambda route: route.fulfill(json={}))
            page.goto(ORIGIN, wait_until='domcontentloaded')
            expect(page.locator('#home-library-load [role=alert]')).to_contain_text('Não consegui carregar')
            expect(page.locator('#home-watchlist .home-empty')).to_have_count(0)
            page.locator('nav [data-tab="library"]').click()
            expect(page.locator('#library-load [role=alert]')).to_be_visible()
            expect(page.locator('#library-grid .empty')).to_have_count(0)
            page.locator('[data-retry-library]').click()
            expect(page.locator('#library-load')).to_be_empty()
            page.locator('[data-filter="watched"]').click()
            page.locator('.poster-card[data-id="tt1335975"]').click()
            page.locator('#add-title').click()
            expect(page.locator('#mark-status')).to_contain_text('Já assisti')
            expect(page.locator('.status-label')).to_contain_text('Quero assistir')
            expect(page.locator('#detail-action-status')).to_contain_text('Adicionado à sua lista')
            # Reversível não confirma (0.28.43): remove na hora, toast
            # escuro oferece Desfazer e restaura o título na lista.
            page.locator('#remove-title').click()
            expect(page.locator('#detail')).not_to_be_visible()
            assert state['removals'] == 1
            expect(page.locator('#toast .toast-undo')).to_be_visible()
            page.locator('#toast .toast-undo').click()
            expect(page.locator('#toast')).to_contain_text('restaurado')
            assert state['items'] and state['items'][0]['id'] == 'tt1335975'
            browser.close()
        print('Falha ao carregar, recuperação, salvamento, remoção direta e Desfazer verificados.')
    finally:
        server.terminate()
        server.wait()

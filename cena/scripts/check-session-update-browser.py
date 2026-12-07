"""Exercise session recovery and automatic update checks without an APK or network update."""
import os
import shutil
import subprocess
import tempfile
import time

from playwright.sync_api import expect, sync_playwright

with tempfile.TemporaryDirectory(prefix='cena-session-') as directory:
    server = subprocess.Popen(
        ['node','server/index.mjs'], env=dict(os.environ, DATA_DIR=directory, PORT='3109'),
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    try:
        time.sleep(1)
        with sync_playwright() as playwright:
            browser=playwright.chromium.launch(
                executable_path=shutil.which('google-chrome') or shutil.which('chromium'),args=['--no-sandbox'],
            )
            page=browser.new_page(viewport={'width':390,'height':840})
            page.route('https://**/*',lambda route:route.fulfill(content_type='application/json',body='{}'))
            page.add_init_script('''
              if (!localStorage.getItem('session-fixture')) {
                localStorage.setItem('session-fixture','true');
                localStorage.setItem('cena.screen-session.v1',JSON.stringify({
                  at:Date.now(),tab:'library',query:'47 Ronin',
                  detail:{id:'tt1335975',type:'movie',name:'47 Ronin',year:'2013'}
                }));
              }
              window.CenaAndroid = {
                appVersion:()=> '0.28.35', ready:()=>{},
                checkUpdates:()=>{
                  sessionStorage.setItem('checks',Number(sessionStorage.getItem('checks')||0)+1);
                  queueMicrotask(()=>window.CenaUpdateResult({status:'available',version:'0.28.36',message:'Nova versão disponível.'}));
                },
                installUpdate:()=>{window.installRequested=true;}
              };
            ''')
            page.goto('http://127.0.0.1:3109',wait_until='domcontentloaded')
            expect(page.get_by_role('dialog',name='47 Ronin')).to_be_visible()
            page.locator('#detail .close').click()
            expect(page.locator('#query')).to_have_value('47 Ronin')
            expect(page.locator('#update-notice')).to_be_visible()
            page.locator('#update-notice button').click()
            expect(page.locator('#update-install')).to_be_visible()
            assert not page.evaluate('Boolean(window.installRequested)')
            page.reload(wait_until='domcontentloaded')
            expect(page.locator('#update-panel')).to_be_visible()
            assert page.evaluate('sessionStorage.getItem("checks")')=='1'
            browser.close()
        print('Sessão restaurada e atualização consultada uma vez, com instalação sob controle do usuário.')
    finally:
        server.terminate()
        server.wait()

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { skeletonGrid } from '../web/view-components.js';

const web = name => readFile(new URL(`../web/${name}`, import.meta.url), 'utf8');

test('Ocultar de Continuar assistindo não apaga poster nem dados assistidos', async () => {
  const [app, qa] = await Promise.all([
    web('app.js'),
    readFile(new URL('../../.github/workflows/cena-browser-qa.yml', import.meta.url), 'utf8'),
  ]);
  // Transient artwork errors persist nothing; only verified artwork replaces a poster.
  assert.match(app, /function persistArtwork\(item, url\) \{\n(?:.*\n)*?\s*if\(!url\|\|!titleArtwork\(item,url\)\)return;/);
  assert.ok(!app.includes("persistArtwork(item,'');item.poster='';"));
  // Browser QA is hermetic (no real image network) and asserts the watched
  // projection, so legitimate background poster enrichment cannot race it.
  assert.ok(!qa.includes('route.continue_()'));
  assert.match(qa, /Hiding must not change watched data: before=/);
});

test('Rodada 1: primário lavanda único, sem a geração reprovada', async () => {
  const [styles, editorial] = await Promise.all([web('styles.css'), web('editorial.css')]);
  assert.ok(!styles.includes('#a35aff') && !styles.includes('#7836ed'));
  assert.match(editorial, /\.primary\{min-height:52px;color:var\(--on-primary\);background:linear-gradient\(130deg,var\(--violet-200\),#c9a6f5\)/);
});

test('Rodada 1: alvos de 44px e piso tipográfico de 11px', async () => {
  const editorial = await web('editorial.css');
  assert.match(editorial, /\.chip\{min-height:44px/);
  assert.match(editorial, /dialog \.close\{width:44px;height:44px\}/);
  assert.match(editorial, /nav button,nav \.camera-nav small\{font-size:var\(--fs-floor\)\}/);
  assert.match(editorial, /--fs-floor:11px/);
  // Scroll-into-view keeps cards clear of the fixed bottom nav.
  assert.match(editorial, /\.resume-card,\.poster-card,main section\[id\]\{scroll-margin-block:16px 112px\}/);
});

test('Rodada 1: skeleton de grade e trilho com shimmer', () => {
  const grid = skeletonGrid('Carregando destaques…');
  assert.match(grid, /skeleton-grid/);
  assert.equal((grid.match(/skeleton-card/g) || []).length, 6);
  assert.match(grid, /role="status"/);
  assert.match(skeletonGrid('Carregando…', true), /skeleton-rail/);
});

test('Rodada 1: processando no botão e indicador deslizante da nav', async () => {
  const [app, index, editorial] = await Promise.all([web('app.js'), web('index.html'), web('editorial.css')]);
  assert.match(app, /function setButtonBusy/);
  assert.match(app, /aria-busy/);
  assert.match(app, /skeletonGrid\('Carregando destaques…',true\)/);
  assert.match(index, /r1-indicator/);
  assert.match(editorial, /nav \.r1-indicator\{[^}]*transition:transform 220ms/);
  assert.match(editorial, /button\[aria-busy="true"\]::before/);
});

test('Estatísticas na nav sai do histórico dedicado e QA centra toda interação', async () => {
  const [app, qa] = await Promise.all([
    web('app.js'),
    readFile(new URL('../../.github/workflows/cena-browser-qa.yml', import.meta.url), 'utf8'),
  ]);
  // Dedicated history hides .profile-sync/.profile-tools; tapping the
  // Estatísticas nav button must return to the full profile, otherwise
  // Sincronização e exportação is unreachable until leaving the tab.
  assert.match(app, /if\(button\.dataset\.tab==='profile'\)\{historyDedicated=false;historyMedia='';\}setTab\(button\.dataset\.tab\)/);
  // Whole fragile-click class: every QA interaction is centered and waited
  // fully inside the viewport first; no bare click/fill/select/check remains.
  assert.match(qa, /def visible\(locator\):/);
  // Run 50488269295: scrolling once and then polling passively timed out on a
  // 48px target at top=920 (viewport 915) after an async re-render pushed it
  // below the fold. The helper must re-scroll on every poll and accept only
  // when the click point hit-tests to the element itself.
  // Whitespace/quote-tolerant: the helper is edited through the web editor,
  // which reformats spacing and quotes; assert the semantics, not formatting.
  assert.match(qa, /el\.scrollIntoView\(\{\s*block:\s*'center',\s*inline:\s*'nearest'\s*\}\)/);
  assert.match(qa, /hitSelf\s*[:=]\s*!!hit\s*&&\s*\(hit\s*===\s*el\s*\|\|\s*el\.contains\(hit\)\)/);
  assert.match(qa, /raise TimeoutError\(f['"]visible timeout:/);
  const bare = qa.split('\n').filter(line =>
    /\.(click|fill|select_option|check|uncheck)\(/.test(line) && !line.includes('visible('));
  assert.deepEqual(bare, []);
});

test('Contrato de extração do build: local-model é do vision QA, mobile-search do browser QA', async () => {
  const [vision, browser] = await Promise.all([
    readFile(new URL('../../.github/workflows/cena-vision-qa.yml', import.meta.url), 'utf8'),
    readFile(new URL('../../.github/workflows/cena-browser-qa.yml', import.meta.url), 'utf8'),
  ]);
  // The public build extracts the emulator script from cena-vision-qa.yml
  // job local-model and the browser script from cena-browser-qa.yml job
  // mobile-search. Reading local-model from the browser file died with
  // KeyError: 'local-model' after the browser QA went green.
  assert.match(vision, /^jobs:\n  local-model:/m);
  assert.match(browser, /^jobs:\n  mobile-search:/m);
  assert.ok(!/^  local-model:/m.test(browser));
  // Every instrumented class named in the vision script exists, so the
  // expected OK (N tests) count can be derived from the sources instead
  // of a hardcoded number that drifts when a test is added.
  const listed = vision.match(/-e class ([A-Za-z0-9.,]+)/)[1].split(',');
  assert.ok(listed.length > 0);
  let count = 0;
  for (const cls of listed) {
    const path = cls.replaceAll('.', '/') + '.kt';
    const src = await readFile(new URL(`../android/app/src/androidTest/java/${path}`, import.meta.url), 'utf8');
    count += (src.match(/@Test\b/g) || []).length;
  }
  assert.ok(count > 0);
});


test('Logo animado: loop no cabeçalho e na Home, still só em reduced-motion', async () => {
  const [app, index] = await Promise.all([web('app.js'), web('index.html')]);
  // 0.28.36 shipped the header as a bare brand-still.webp and gated the
  // Home emblem loop behind min-width:700px, so on a phone the logo was
  // static. The 0.28.35 contract: animated loop by default, still only
  // when the device asks for reduced motion.
  const picture = /<picture><source media="\(prefers-reduced-motion: reduce\)" srcset="brand-still\.webp"><source type="image\/webp" srcset="brand-loop\.webp"><img src="brand-mark\.png" alt=""><\/picture>/;
  assert.match(index, picture);
  assert.match(app, picture);
  assert.ok(!index.includes('<img src="brand-still.webp"'));
  assert.ok(!app.includes('min-width: 700px'));
  // The verification scripts must demand the same contract: the 0.28.37
  // publication failed because check-packaged-apk.py still asserted the
  // degraded static header ('brand-loop.webp' not in index), and the
  // accessibility check expected the bare still as the <img> src.
  const [packaged, a11y] = await Promise.all([
    readFile(new URL('../scripts/check-packaged-apk.py', import.meta.url), 'utf8'),
    readFile(new URL('../scripts/check-accessibility-browser.py', import.meta.url), 'utf8'),
  ]);
  assert.ok(!packaged.includes("'brand-loop.webp' not in index"));
  assert.match(packaged, /picture in index/);
  assert.match(packaged, /picture in app/);
  assert.ok(!a11y.includes("to_have_attribute('src', 'brand-still.webp')"));
  assert.match(a11y, /currentSrc\.endsWith\('\/brand-still\.webp'\)/);
});

test('Upgrade Android deriva a versão de version.json, sem literal velho', async () => {
  // The 0.28.37 publication failed in AssetsUpgradeTest: it hardcoded
  // 0.28.33 while the app was 0.28.37 (and the emulator then timed out).
  // The single source of truth is web/version.json, bundled in the APK
  // assets and read by Gradle; the instrumented test must derive from it.
  const upgrade = await readFile(
    new URL('../android/app/src/androidTest/java/app/cena/AssetsUpgradeTest.kt', import.meta.url),
    'utf8',
  );
  const code = upgrade.replace(/\/\/.*$/gm, '');
  assert.ok(!/\b\d+\.\d+\.\d+\b/.test(code), 'versão hardcoded no teste de upgrade');
  assert.match(upgrade, /assets\.open\("version\.json"\)/);
  assert.match(upgrade, /assertEquals\(version, installed\.versionName\)/);
  assert.match(upgrade, /assertEquals\(bundled\.getLong\("code"\), installed\.longVersionCode\)/);
  assert.match(upgrade, /contains\("\/cena-\$version\/"\)/);
});

test('Script do emulador: nenhum adb sem timeout, diagnóstico nunca congela o job', async () => {
  // The 0.28.37 publication froze three times at the same point: a test
  // failed (or the emulator dropped offline), the diagnostics branch ran
  // 'adb root; adb wait-for-device' with no timeout, and the job hung
  // ~1h40 printing 'adb: device offline / - waiting for device -'.
  // Every adb call in the extracted emulator script must be bounded, and
  // diagnostics must be best-effort (|| true), never a bare wait.
  const vision = await readFile(
    new URL('../../.github/workflows/cena-vision-qa.yml', import.meta.url), 'utf8');
  const script = vision.split('script: |')[1];
  const adbLines = script.split('\n')
    .map(line => line.trim())
    .filter(line => /\badb\b/.test(line) && !line.startsWith('#'));
  assert.ok(adbLines.length > 0);
  for (const line of adbLines) {
    // Every adb invocation on the line is preceded by its own timeout
    // (the diagnostics line chains two bounded calls with || true).
    const bare = line.replace(/timeout \d+s adb\b/g, '');
    assert.ok(!/\badb\b/.test(bare), `adb sem timeout: ${line}`);
  }
  assert.ok(!/adb root/.test(script.replace(/#.*$/gm, '')), 'adb root no diagnóstico');
  assert.ok(!/wait-for-device/.test(script.replace(/#.*$/gm, '')), 'wait-for-device sem teto');
  // The public build patches 'timeout 420s' to 720s when extracting this
  // script; keep that literal so the patch keeps applying.
  assert.match(script, /timeout 420s adb shell am instrument/);
});

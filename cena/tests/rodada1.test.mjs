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
  const bare = qa.split('\n').filter(line =>
    /\.(click|fill|select_option|check|uncheck)\(/.test(line) && !line.includes('visible('));
  assert.deepEqual(bare, []);
});

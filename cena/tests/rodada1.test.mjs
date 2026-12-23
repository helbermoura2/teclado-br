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
  assert.match(editorial, /\.primary\{min-height:52px;color:var\(--on-primary\);background:linear-gradient\(130deg,var\(--violet-200\),var\(--primary-end\)\)/);
});

test('Rodada 1: alvos de 44px e piso tipográfico de 11px', async () => {
  const editorial = await web('editorial.css');
  assert.match(editorial, /\.chip\{min-height:44px/);
  assert.match(editorial, /dialog \.close\{width:44px;height:44px\}/);
  assert.match(editorial, /nav button,nav \.camera-nav small\{font-size:var\(--fs-floor\)\}/);
  const tokens = await web('tokens.css');
  assert.match(tokens, /--fs-floor:\s*11px/);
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
  // Downloads stay inside the version folder: the polling form checks
  // location.pathname.includes('/cena-$version/') (the old instant
  // contains("/cena-$version/") assert raced the WebView on 2 cores).
  assert.match(upgrade, /location\.pathname\.includes\('\/cena-\$version\/'\)/);
});

test('Testes Android: título da Capturar atual e sessão isolada entre testes', async () => {
  // 0.28.45 publication (run 50633875639): AssetsUpgradeTest still waited
  // for the old scan heading 'Capturar' while the shipped studio heading
  // is 'Descubra pelo olhar.' — a deterministic timeout, not a flake.
  // The failure also left the saved screen session on the scan tab, and
  // StoryArtworkTest reloads expecting the home poster card, so it must
  // isolate itself from the previous test's session instead of inheriting
  // whatever tab was left behind.
  const [app, upgrade, story] = await Promise.all([
    web('app.js'),
    readFile(new URL('../android/app/src/androidTest/java/app/cena/AssetsUpgradeTest.kt', import.meta.url), 'utf8'),
    readFile(new URL('../android/app/src/androidTest/java/app/cena/StoryArtworkTest.kt', import.meta.url), 'utf8'),
  ]);
  assert.match(app, /<h1>Descubra pelo <span>olhar\.<\/span><\/h1>/);
  assert.match(upgrade, /includes\('Descubra pelo'\)/);
  assert.match(upgrade, /includes\('olhar\.'\)/);
  assert.ok(!upgrade.includes("includes('Capturar')"), 'título velho da Capturar no teste de upgrade');
  const seed = story.indexOf("localStorage.setItem('cena.local.items.v1'");
  assert.ok(seed > 0);
  const beforeSeed = story.slice(0, seed);
  assert.match(beforeSeed, /nav \[data-tab=home\]/);
  assert.match(beforeSeed, /localStorage\.removeItem\('cena\.screen-session\.v1'\)/);
  // Items are a managed key (native SQLite wins over localStorage), so
  // the seed must also go through the bridge.
  assert.match(story, /dataPut\?\.\('cena\.local\.items\.v1',seed\)/);
  // 0.28.45 publication (run 50637065441): story notes are a managed key
  // too — a note left by an earlier test in the same session (invalid
  // rating) keeps #share-story disabled after the poster loads. The
  // isolation must clear notes through the bridge before seeding, and
  // the poster/share check must poll instead of asserting instantly.
  assert.match(beforeSeed, /dataPut\?\.\('cena\.story\.notes\.v1','\{\}'\)/);
  assert.match(story, /until\(scenario,"document\.querySelector\('#story-canvas'\)\?\.dataset\.posterLoaded==='true' && !document\.querySelector\('#share-story'\)\?\.disabled",30\)/);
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

test('Emulador: RAM do convidado contida, userdata folgada', async () => {
  // The emulator process itself died mid-instrumentation on the 0.28.37
  // and 0.28.38 publication runs ('adb: device offline', then
  // 'device emulator-5554 not found'): the whole qemu/adbd vanished,
  // which is host-side death (runner OOM/disk), not an app crash — an
  // app OOM would fail instrumentation with the device still online.
  // Guest RAM is the emulator's host RSS: 4096 MB on a 4-vCPU runner
  // that also holds Gradle/Kotlin daemons, leftover browser QA and the
  // llama.cpp build leaves no headroom. 3072 MB still dwarfs what the
  // suite needs (GGUF mmap ~640 MB + CLIP + WebView), and the 8192 MB
  // userdata partition stays so installs + model copy never fill it.
  const vision = await readFile(
    new URL('../../.github/workflows/cena-vision-qa.yml', import.meta.url), 'utf8');
  const options = vision.match(/emulator-options:\s*(.+)/)?.[1] ?? '';
  assert.match(options, /-memory\s+3072\b/, 'RAM do emulador contida em 3072');
  assert.match(options, /-partition-size\s+8192\b/, 'userdata de 8192 mantida');
  assert.match(options, /-no-snapshot\b/, 'sem snapshot (boot limpo)');
});

// ---- Premium VIP leva 1 (0.28.38): tópicos 1/15/16/18/26 da auditoria ----
// Asserts tolerantes a espaçamento/formatação: comportamento e desenho,
// não literal frágil. CSS é lido na ordem de carga (styles -> editorial).

function cssRules(...sheets) {
  const rules = [];
  for (const sheet of sheets) {
    const clean = sheet.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const match of clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      rules.push({ selector: match[1].trim(), body: match[2], order: rules.length });
    }
  }
  return rules;
}

function declaration(body, property) {
  const match = body.match(new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([^;]+)`));
  return match ? match[1].trim() : null;
}

function pxValue(value) {
  if (!value) return null;
  const scale = { '--fs-floor': 11, '--fs-meta': 12.5, '--fs-ui': 14, '--fs-body': 15, '--fs-h': 18, '--fs-title': 24, '--fs-display': 34 };
  const token = value.match(/var\(\s*(--fs-[a-z]+)\s*\)/)?.[1];
  if (token && token in scale) return scale[token];
  const match = value.match(/([\d.]+)px/);
  return match ? Number(match[1]) : null;
}

function specificity(selector) {
  return [
    (selector.match(/#/g) || []).length,
    (selector.match(/\.|::?[a-z-]+(?:\(|\b)|\[/g) || []).length,
    (selector.match(/(?:^|[\s>+~])([a-z][a-z0-9-]*)/gi) || []).length,
  ];
}

test('Premium VIP 1: Conexões do header é pílula, não círculo 44 forçado com texto', async () => {
  const editorial = await web('editorial.css');
  const rules = cssRules(editorial).filter(rule => rule.selector.includes('#profile-shortcut'));
  assert.ok(rules.length > 0, '#profile-shortcut sem regra no editorial.css');
  // O resíduo da R1 forçava width:44px (círculo) num botão com o texto
  // "Conexões" dentro. Nenhuma regra do atalho pode fixar essa largura;
  // min-width:44px (alvo de toque) continua bem-vindo.
  for (const rule of rules) {
    assert.notEqual(pxValue(declaration(rule.body, 'width')), 44,
      `#profile-shortcut com width:44px fixo: ${rule.selector}{${rule.body}}`);
  }
  // Desenho pílula: largura automática (acompanha ícone+texto) ou raio total.
  const pill = rules.some(rule =>
    /^auto\b/.test(declaration(rule.body, 'width') || '') ||
    /^(999(px)?|full)/.test(declaration(rule.body, 'border-radius') || ''));
  assert.ok(pill, '#profile-shortcut sem desenho de pílula (width:auto ou border-radius total)');
});

test('Premium VIP 1: retry do Descobrir tem alvo de pelo menos 44px', async () => {
  const [styles, editorial] = await Promise.all([web('styles.css'), web('editorial.css')]);
  const rules = cssRules(styles, editorial);
  for (const cls of ['.highlight-retry', '.top-rated-retry']) {
    const heights = rules
      .filter(rule => rule.selector.split(',').some(part => part.includes(cls)))
      .flatMap(rule => [pxValue(declaration(rule.body, 'min-height')),
        pxValue(declaration(rule.body, 'height'))])
      .filter(value => value !== null);
    assert.ok(heights.some(value => value >= 44),
      `${cls} sem min-height/height >= 44px (achado: ${heights.join(', ') || 'nenhum'})`);
  }
});

test('Premium VIP 1: piso de 11px nas Estatísticas sem escape de especificidade', async () => {
  const [styles, editorial] = await Promise.all([web('styles.css'), web('editorial.css')]);
  // O escape: "#history-stats … span" a 10px vencia a lista da R1 por
  // especificidade. Vale a declaração vencedora (especificidade, depois
  // ordem de carga), não qualquer declaração antiga já sobrescrita.
  const candidates = [];
  for (const rule of cssRules(styles, editorial)) {
    for (const part of rule.selector.split(',').map(s => s.trim())) {
      if (!/(?:#history-stats|\.history-stat-grid|\.stats-year-strip)/.test(part)) continue;
      if (!/\bspan\b/.test(part)) continue;
      const size = pxValue(declaration(rule.body, 'font-size'));
      if (size !== null) candidates.push({ part, size, order: rule.order, spec: specificity(part) });
    }
  }
  assert.ok(candidates.length > 0, 'nenhuma regra de span das Estatísticas encontrada');
  const winner = candidates.sort((a, b) =>
    a.spec[0] - b.spec[0] || a.spec[1] - b.spec[1] || a.spec[2] - b.spec[2] || a.order - b.order).at(-1);
  assert.ok(winner.size >= 11,
    `piso furado nas Estatísticas: ${winner.part} vence com ${winner.size}px`);
});

test('Premium VIP 26: CSP fecha form-action em self', async () => {
  const index = await web('index.html');
  const csp = index.match(/Content-Security-Policy"[^>]*content="([^"]+)"/)?.[1] || '';
  assert.ok(csp, 'meta CSP não encontrada no index.html');
  assert.match(csp, /form-action\s+'self'/);
  // O fechamento novo não pode afrouxar o que já era fechado.
  assert.match(csp, /default-src\s+'self'/);
  assert.match(csp, /object-src\s+'none'/);
  assert.match(csp, /base-uri\s+'none'/);
});

test('Premium VIP 18: brand-loop pausa fora de tela, loop continua o padrão', async () => {
  const [app, index] = await Promise.all([web('app.js'), web('index.html')]);
  // Contrato existente (0.28.37) não quebra: loop por padrão no HTML e no
  // emblema da Home, still só para prefers-reduced-motion.
  const picture = /<picture><source media="\(prefers-reduced-motion: reduce\)" srcset="brand-still\.webp"><source type="image\/webp" srcset="brand-loop\.webp"><img src="brand-mark\.png" alt=""><\/picture>/;
  assert.match(index, picture);
  assert.match(app, picture);
  // Pausa: observador de viewport e/ou aba oculta trocando para o still.
  // IntersectionObserver/visibilitychange já existiam para outras coisas,
  // então exige-se a troca para brand-still além do <picture> (segunda
  // ocorrência no app.js) ou proximidade brand<->observador no código.
  assert.match(app, /IntersectionObserver/);
  assert.match(app, /visibilitychange/);
  const stillUses = (app.match(/brand-still/g) || []).length;
  const nearBrand = /brand(?:-loop|-still|Loop|Still|Pause|pause)[\s\S]{0,1200}?(?:IntersectionObserver|visibilitychange|document\.hidden|isIntersecting)/.test(app) ||
    /(?:IntersectionObserver|visibilitychange)[\s\S]{0,1200}?brand(?:-loop|-still|Loop|Still|Pause|pause)/.test(app);
  assert.ok(stillUses >= 2 || nearBrand,
    'brand-loop sem pausa: nenhuma troca para brand-still fora do <picture>');
});

test('Premium VIP 15: release assinado com shrink ligado por padrão', async () => {
  const gradle = await readFile(
    new URL('../android/app/build.gradle.kts', import.meta.url), 'utf8');
  // Shrink não pode ser opt-in (== "true"): ou ligado direto, ou ligado
  // salvo desligamento explícito. Vale para código e recursos.
  assert.ok(!/gradleProperty\(\s*"cenaShrinkRelease"\s*\)[^\n]*==\s*"true"/.test(gradle),
    'shrink do release continua opt-in via cenaShrinkRelease == "true"');
  for (const flag of ['isMinifyEnabled', 'isShrinkResources']) {
    const value = gradle.match(new RegExp(`${flag}\\s*=\\s*([^\\n]+)`))?.[1]?.trim() || '';
    assert.ok(/^(true|shrink\w*)$/.test(value),
      `${flag} não está ligado por padrão (achado: ${value || 'ausente'})`);
  }
  // Workflow de publicação (repo cena-downloads, irmão local): o passo do
  // APK do celular (arm64 + edição next) compila release, não debug. Fora
  // do layout local (CI do repo de código) o arquivo não existe e só o
  // Gradle acima é cobrado.
  let workflow = null;
  try {
    workflow = await readFile(new URL(
      '../../../downloads/.github/workflows/cena-build-public.yml', import.meta.url), 'utf8');
  } catch { /* sem o repo irmão: nada a cobrar aqui */ }
  if (workflow !== null) {
    // Só o APK do celular (arm64 + edição next); o build x86_64 de teste
    // em emulador pode continuar debug.
    const phoneLines = workflow.split('\n')
      .filter(line => /cenaAbi=arm64/.test(line) && /cenaEdition=next/.test(line) && /assemble\w+/.test(line));
    assert.ok(phoneLines.length > 0, 'passo do APK do celular não encontrado no workflow');
    for (const line of phoneLines) {
      assert.match(line, /assembleRelease/, `APK do celular sem assembleRelease: ${line.trim()}`);
      assert.ok(!/assembleDebug/.test(line), `APK do celular ainda em debug: ${line.trim()}`);
    }
  }
});

test('Premium VIP 16: atualização com progresso, retomada Range e ETag', async () => {
  const update = await readFile(
    new URL('../android/app/src/main/java/app/cena/UpdateManager.kt', import.meta.url), 'utf8');
  // Comportamento, não formatação: pede o restante com Range, reporta
  // progresso do download e revalida com ETag (If-None-Match) em vez de
  // gastar cota/baixar de novo. As verificações (digest/assinatura) ficam.
  assert.match(update, /\bRange\b/);
  assert.match(update, /progress/i);
  assert.match(update, /If-None-Match/);
  assert.match(update, /ETag/i);
});

// ---- Premium VIP Rodada 2 (0.28.39): tópicos 2/3/4 da auditoria ----

test('Rodada 2: tokens oklch num :root só, aliases legados vivos', async () => {
  const [tokens, styles, editorial, index] = await Promise.all([
    web('tokens.css'), web('styles.css'), web('editorial.css'), web('index.html')]);
  // Rampa fechada do plano §2.1 em oklch, com fallback hex declarado antes.
  for (const token of ['--bg-0', '--surface-1', '--surface-2', '--surface-3',
    '--text-1', '--text-2', '--text-3', '--violet-200', '--violet-400',
    '--violet-600', '--on-primary', '--rating-gold', '--status-want',
    '--status-watched', '--status-progress', '--danger', '--info']) {
    assert.match(tokens, new RegExp(`${token}:`), `token ${token} ausente`);
  }
  assert.ok((tokens.match(/oklch\(/g) || []).length >= 15, 'rampa sem oklch de verdade');
  // Um :root só: definição de token fora de tokens.css não volta. Seletores
  // ":root :focus-visible" são regra, não definição — não contam.
  for (const [name, sheet] of [['styles.css', styles], ['editorial.css', editorial]]) {
    assert.ok(!/:root\s*\{/.test(sheet.replace(/\/\*[\s\S]*?\*\//g, '')),
      `${name} voltou a definir :root`);
  }
  // tokens.css carrega antes das camadas que consomem os tokens.
  assert.ok(index.indexOf('tokens.css') > -1 &&
    index.indexOf('tokens.css') < index.indexOf('styles.css'),
    'tokens.css fora da ordem de carga');
});

test('Rodada 2: escala tipográfica fechada, piso de 11px sem escape', async () => {
  const [tokens, styles, editorial] = await Promise.all([
    web('tokens.css'), web('styles.css'), web('editorial.css')]);
  for (const [token, px] of [['--fs-display', 34], ['--fs-title', 24],
    ['--fs-h', 18], ['--fs-body', 15], ['--fs-ui', 14], ['--fs-meta', 12.5],
    ['--fs-floor', 11]]) {
    assert.match(tokens, new RegExp(`${token}:\\s*${px}px`), `${token} fora da escala`);
  }
  // Nenhum font-size de informação abaixo do piso, em nenhuma camada —
  // nem na forma longa nem no shorthand font:.
  for (const [name, sheet] of [['styles.css', styles], ['editorial.css', editorial]]) {
    const clean = sheet.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const match of clean.matchAll(/font-size:\s*([\d.]+)px/g)) {
      assert.ok(Number(match[1]) >= 11, `${name}: font-size ${match[1]}px abaixo do piso`);
    }
    for (const match of clean.matchAll(/font:(?:\d+\s+)?([\d.]+)px/g)) {
      assert.ok(Number(match[1]) >= 11, `${name}: font shorthand ${match[1]}px abaixo do piso`);
    }
  }
  assert.match(editorial, /font-variant-numeric:\s*tabular-nums/);
});

test('Rodada 2: ícones Remix vendorizados, glifo de ação aposentado', async () => {
  const [icons, app, view, index, license] = await Promise.all([
    web('icons.js'), web('app.js'), web('view-components.js'),
    web('index.html'), web('icons/LICENSE-remixicon.txt')]);
  assert.match(icons, /Remix Icon v4\.8\.0/);
  assert.match(license, /Apache License/);
  for (const name of ['check-line', 'bookmark-line', 'time-line', 'star-line',
    'heart-line', 'arrow-left-line', 'close-line', 'search-line', 'play-line',
    'sparkling-line', 'share-forward-line', 'restart-line', 'film-line']) {
    assert.ok(icons.includes(`"${name}"`), `ícone ${name} fora do subset`);
  }
  // Glifo de ação não volta para a UI (prosa com → e a arte do Story ficam).
  for (const glyph of ['✧', '✦', '←', '♥', '♡', '☆', '↗', '›', '▶', '↺', '⌕', '▤']) {
    assert.ok(!app.includes(glyph), `glifo ${glyph} voltou ao app.js`);
    assert.ok(!view.includes(glyph), `glifo ${glyph} voltou ao view-components.js`);
  }
  assert.ok(!index.includes('>×</button>'), 'fechar voltou a ser glifo ×');
  // Status sempre forma + rótulo: chips da lista e selo do detalhe.
  // 0.28.43: chips gerados do mapa de status, forma + rótulo + contagem.
  assert.match(app, /\['watchlist','Quero assistir'\],\['watched','Já assisti'\],\['progress','Em andamento'\]/);
  assert.match(app, /statusIcon\(value\)/);
  assert.match(app, /chip-count/);
  // Rodada 3: o selo do detalhe virou pílula de status no topo da ficha.
  assert.match(app, /detail-status-pill status-label/);
  assert.match(app, /statusIcon\(pillStatus,15\)/);
  assert.match(icons, /watchlist: 'bookmark-line'/);
  assert.match(icons, /watched: 'check-line'/);
  assert.match(icons, /progress: 'time-line'/);
});

// ---- Home viva (0.28.40): P1–P12 aprovados pelo Helber ----

test('Home viva: camada de movimento ligada, guardas de pausa e reduced-motion', async () => {
  const [home, index, app] = await Promise.all([
    web('home.css'), web('index.html'), web('app.js')]);
  assert.ok(index.indexOf('editorial.css') > -1 &&
    index.indexOf('editorial.css') < index.indexOf('home.css'),
    'home.css fora da ordem de carga');
  for (const marker of ['home-rise', 'reveal-pending', 'hero-breathe',
    'resume-kenburns', 'progress-grow', 'poster-settle', 'cena-poster',
    'diary-from-right', 'section-action', 'home-empty-state',
    'camera-halo', 'motion-paused', 'motion-hidden',
    'prefers-reduced-motion']) {
    assert.ok(home.includes(marker), `home.css sem ${marker}`);
  }
  // Movimento contínuo pausa fora da tela e com aba oculta.
  assert.match(app, /homeMotionObserver/);
  assert.match(app, /motion-hidden/);
  // Cascata só na entrada/troca de aba: refresh não repete.
  assert.match(app, /homeCascadePending=true/);
  assert.match(app, /homeCascadePending=false/);
});

test('Home viva: cabeçalho único, legenda aposentada da home, % real', async () => {
  const app = await web('app.js');
  for (const old of ['Ver histórico', 'id="see-series">Ver todas', '>Explorar<', 'Seu catálogo']) {
    assert.ok(!app.includes(old), `cabeçalho antigo voltou: ${old}`);
  }
  assert.ok((app.match(/section-action/g) || []).length >= 5,
    'cabeçalho único sem ações suficientes');
  // P12: a legenda sai da home (a Minha lista mantém a dela).
  const homeFn = app.slice(app.indexOf('function home()'),
    app.indexOf('function renderHomeRecommendations()'));
  assert.ok(!homeFn.includes('viewingLegend()'), 'Legenda das barras voltou à home');
  // P3: percentual exibido é o valor real calculado, com barra animada.
  assert.match(app, /resume-percent">\$\{percent\}%/);
  assert.match(app, /--p:\$\{percent\}%/);
  // Ribbon forma + rótulo também no update.
  assert.match(app, /ribbonIcons\[color\]/);
});

test('Home viva: pôster→ficha com View Transition e fallback', async () => {
  const app = await web('app.js');
  assert.match(app, /startViewTransition/);
  assert.match(app, /viewTransitionName='cena-poster'/);
  assert.match(app, /prefers-reduced-motion: no-preference/);
  assert.match(app, /function closeDetail\(\)/);
});

test('Servidor serve todo arquivo referenciado pela web (imports e index)', async () => {
  // Rodada 2: icons.js/tokens.css novos ficaram fora da allowlist do
  // servidor, o módulo do app morria no 404 e a navegação nunca renderizava
  // (QA esperando #open-collections). Toda referência local da web —
  // import relativo ou href/src do index — precisa estar servida.
  const { readdir } = await import('node:fs/promises');
  const server = await readFile(new URL('../server/app.mjs', import.meta.url), 'utf8');
  const served = new Set([...server.matchAll(/'(\/[^']+)'\s*:\s*\[/g)].map(m => m[1]));
  const webDir = new URL('../web/', import.meta.url);
  const refs = new Set();
  for (const name of await readdir(webDir)) {
    if (!/\.(js|html)$/.test(name)) continue;
    const text = await readFile(new URL(name, webDir), 'utf8');
    for (const m of text.matchAll(/from '\.\/([\w.-]+)'/g)) refs.add('/' + m[1]);
    for (const m of text.matchAll(/(?:href|src)="([\w./-]+)"/g)) {
      if (!m[1].startsWith('http')) refs.add('/' + m[1]);
    }
  }
  const missing = [...refs].filter(r => !served.has(r)).sort();
  assert.deepEqual(missing, [], `arquivos referenciados sem rota no servidor: ${missing}`);
});

// ---- Ficha reorganizada (0.28.42): tópicos 6+22 aprovados pelo Helber ----

test('Ficha: primário contextual fixo, grade 2×2, terciários, remover isolado', async () => {
  const [detail, index, app] = await Promise.all([
    web('detail.css'), web('index.html'), web('app.js')]);
  assert.ok(index.indexOf('home.css') > -1 &&
    index.indexOf('home.css') < index.indexOf('detail.css'),
    'detail.css fora da ordem de carga');
  for (const marker of ['detail-footer', 'detail-action-grid',
    'detail-status-pill', 'detail-tertiary', 'detail-remove-zone',
    'detail-skeleton', 'detail-cascade', 'prefers-reduced-motion']) {
    assert.ok(detail.includes(marker), `detail.css sem ${marker}`);
  }
  // Primário contextual por estado, nunca o inerte antigo.
  assert.match(app, /detailPrimaryAction\(saved,item\)/);
  assert.ok(!app.includes('Está na minha lista'), 'primário inerte voltou');
  for (const id of ['where-watch', 'detail-providers', 'detail-direct-send']) {
    assert.ok(app.includes(`id="${id}"`), `ficha sem #${id}`);
  }
  // Onde assistir: JustWatch externo, filtro e cache com idade.
  assert.match(app, /Abrir no JustWatch Brasil/);
  assert.match(app, /Só nos meus serviços/);
  assert.match(app, /writeAvailabilityCache/);
  assert.match(app, /newSubscriptionServices/);
});

// ---- Estados completos (0.28.43): tópicos 7+11 aprovados pelo Helber ----

test('Estados: toast Desfazer, vazio por status, confirmação só no irreversível', async () => {
  const [states, css, index, app] = await Promise.all([
    web('states.js'), web('states.css'), web('index.html'), web('app.js')]);
  assert.ok(index.indexOf('detail.css') > -1 &&
    index.indexOf('detail.css') < index.indexOf('states.css'),
    'states.css fora da ordem de carga');
  for (const marker of ['toast-undo', 'toast-bar', 'empty-state', 'chip-count', 'prefers-reduced-motion']) {
    assert.ok(css.includes(marker), `states.css sem ${marker}`);
  }
  assert.match(states, /TOAST_UNDO_MS = 6000/);
  assert.match(states, /SKELETON_TIMEOUT_MS = 8000/);
  // Remover é reversível: sem confirmação, com Desfazer restaurando sync.
  assert.ok(!app.includes('remove-confirmation'), 'confirmação de remoção voltou');
  assert.match(app, /toast\(`“\$\{previous\.name/);
  assert.match(app, /emptyState\(filter\)/);
  assert.match(app, /irreversibleConfirmText/);
  assert.match(app, /librarySavedLabel/);
});

// ---- Loop da IA + Capturar (0.28.46): tópicos 28+29+9 aprovados ----

test('Loop/Capturar: feedback no cartão, perfil editável, etapas e selo', async () => {
  const [css, index, app] = await Promise.all([
    web('loop.css'), web('index.html'), web('app.js')]);
  assert.ok(index.indexOf('discover.css') > -1 &&
    index.indexOf('discover.css') < index.indexOf('loop.css'),
    'loop.css fora da ordem de carga');
  for (const marker of ['card-feedback', 'taste-chip', 'capture-stage',
    'scanline', 'most-probable-badge', 'prefers-reduced-motion']) {
    assert.ok(css.includes(marker), `loop.css sem ${marker}`);
  }
  // Feedback em um toque no cartão, com Desfazer e desfecho local.
  assert.match(app, /data-card-feedback="dislike"/);
  assert.match(app, /data-card-feedback="seen"/);
  assert.match(app, /applyCardFeedback\(storage,item,value\)/);
  assert.match(app, /recordSuggestionOutcome/);
  assert.ok(!app.includes('Abra um título para dar seu feedback'),
    'feedback só na ficha voltou');
  // Perfil de gosto visível e editável no Descobrir.
  assert.match(app, /id="taste-profile"/);
  assert.match(app, /buildTasteProfile\(/);
  assert.match(app, /setTasteAdjustment\(storage/);
  // Capturar: etapas reais, selo só com limiar, Correto primário, veto.
  assert.match(app, /captureStageStates\(captureStage\)/);
  assert.match(app, /onStage:setCaptureStage/);
  assert.match(app, /mostProbable\(searchResults\)/);
  assert.match(app, /class="primary capture-correct-primary" id="capture-correct"/);
  assert.match(app, /captureMemory\.veto\(capture\.reading,item\)/);
  assert.match(app, /id="scan-clear"/);
});

// Regressão 0.28.46: estado Trakt tardio fechava o details de configuração
// e apagava o Client ID, escondendo o botão Salvar cadastro.
test('Conexões: configurar Trakt não fecha nem some com estado tardio', async () => {
  const app = await web('app.js');
  assert.match(app, /id="trakt-config-details"/);
  assert.match(app, /id="trakt-config-summary"/);
  assert.match(app, /const configOpen = panel\.querySelector\('#trakt-config-details'\)\?\.open/);
  assert.match(app, /const clientId = panel\.querySelector\('#trakt-client-id'\)\?\.value/);
  assert.match(app, /if \(details && configOpen\) details\.open = true/);
  assert.match(app, /if \(input && clientId\) input\.value = clientId/);
  // Painel Trakt renderiza antes das montagens opcionais de Conexões e a
  // contagem da memória das capturas não pode derrubar a tela.
  const local = app.slice(app.indexOf('function localConnection()'));
  assert.ok(local.indexOf('renderTraktPanel();') > -1 &&
    local.indexOf('renderTraktPanel();') < local.indexOf('mountNuvioCopy'),
    'Trakt renderiza depois das montagens opcionais');
  assert.match(local, /try \{ captureMemoryCount = captureMemory\.size\(\) \+ captureMemory\.vetoSize\(\); \} catch \{\}/);
});

// Regressão 0.28.46: no Descobrir, cartão novo tinha o wrap calculado
// antes da criação (undefined) e o insertBefore derrubava a tela com o
// grid vazio, mesmo com as sugestões já carregadas na Home.
test('Descobrir: wrap do cartão novo é calculado depois da criação', async () => {
  const app = await web('app.js');
  const patch = app.slice(app.indexOf('function patchRecommendationCards'),
    app.indexOf('function tasteFingerprint'));
  assert.ok(patch.indexOf("template.content.querySelector('.poster-card')") > -1 &&
    patch.indexOf("template.content.querySelector('.poster-card')") <
    patch.indexOf("const wrap=card.closest('.rec-card-wrap')||card;"),
    'wrap calculado antes de criar o cartão');
  assert.ok(!patch.includes("const wrap=card?.closest('.rec-card-wrap')||card;"),
    'wrap opcional antes da criação voltou');
});

// Regressão 0.28.46: a explicação multi-sinal aprovada diz os gêneros e a
// semente ("Policial + Drama — como em Favorito policial"); o QA de
// navegador ainda esperava o texto antigo "em comum" e reprovava o build.
test('Descobrir: QA espera a explicação multi-sinal aprovada', async () => {
  const qa = await readFile(new URL('../../.github/workflows/cena-browser-qa.yml', import.meta.url), 'utf8');
  assert.ok(qa.includes("to_contain_text('Policial + Drama — como em Favorito policial')"),
    'QA sem a explicação multi-sinal aprovada');
  assert.ok(!qa.includes("to_contain_text('em comum')"),
    'expectativa antiga "em comum" voltou ao QA');
});

// Leva 0.28.47 (tópicos 12+13+14): retrospectiva protagonista, Stories
// nota tocável duas casas e movimento fino — sem border-trail.
test('Retrospectiva protagonista, nota 8,48 e movimento fino', async () => {
  const [app, retro, editor, layout, css, index, server] = await Promise.all([
    web('app.js'), web('retrospective.js'), web('story-editor.js'),
    web('story-layout.js'), web('retro.css'), web('index.html'),
    readFile(new URL('../server/app.mjs', import.meta.url), 'utf8'),
  ]);
  // 12: Seu ano em cena fora do details, filtros depois do número.
  assert.match(retro, /Seu ano em cena/);
  assert.match(retro, /recap-kpi-grid/);
  assert.match(retro, /export function slideNumber/);
  assert.ok(!app.includes('<summary>Retrospectiva e backup</summary>'),
    'retrospectiva enterrada no details voltou');
  const profile = app.slice(app.indexOf('function profile()'), app.indexOf('function paintPeriod()'));
  assert.ok(profile.indexOf('id="history-stats"') > -1 &&
    profile.indexOf('id="history-stats"') < profile.indexOf('history-filters'),
    'filtros voltaram antes do número');
  assert.ok(profile.indexOf('id="retrospective-panel"') < profile.indexOf('history-filters'),
    'retrospectiva depois dos filtros');
  // 12: Conexões com estado real + chevron e erro inline do TMDB.
  assert.match(app, /connection-state \$\{traktState\.connected\?'is-on':''\}/);
  assert.match(app, /id="streaming-key-error"/);
  assert.match(css, /\.connection-jumps button\{[^}]*min-height:56px/);
  // 13: escala tocável passo 0,01, duas casas, campo mantido, molduras.
  assert.match(editor, /id="story-rating-scale" type="range" min="0" max="10" step="0\.01"/);
  assert.match(editor, /minimumFractionDigits:2,maximumFractionDigits:2/);
  assert.match(editor, /placeholder="Ex\.: 8,48"/);
  assert.match(editor, /data-story-frame=/);
  assert.match(editor, /class="story-toggle"/);
  assert.match(layout, /frame='classica'/);
  assert.match(layout, /canvas\.dataset\.storyFrame=frame/);
  // 14: stagger teto 8, crossfade, reduced-motion; sem border-trail.
  assert.match(css, /nth-child\(n\+9\)\{animation:none\}/);
  assert.match(css, /\.recommendation-shelf\{animation:retro-fade/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.ok(!css.includes('border-trail'), 'border-trail entrou sem aprovação');
  // Camada ligada no index e servida pelo servidor local.
  assert.ok(index.indexOf('loop.css') > -1 && index.indexOf('loop.css') < index.indexOf('retro.css'));
  assert.match(server, /'\/retro\.css':\['retro\.css','text\/css'\]/);
  // Pílula de estado acompanha atualização tardia sem re-renderizar
  // Conexões (contrato do Trakt preservado) e label da retrospectiva
  // acompanha o prefixo (backup não aponta para o select errado).
  assert.match(app, /function updateConnectionPills\(\)/);
  assert.match(app, /data-connection-state=/);
  assert.match(retro, /yearLabel\.htmlFor=prefix\+'-year'/);
  const icons = await web('icons.js');
  for (const name of ['download-line', 'arrow-right-s-line', 'share-forward-line', 'star-line'])
    assert.ok(icons.includes(`"${name}"`), `ícone ${name} fora do subset vendorizado`);
});

// Regressão 0.28.48 (foto do Helber): no Semelhantes os cartões saíam
// com ~34px — capa em pílula, título "Co…", selo transbordando. O wrap
// tinha width:calc((100% - 24px)/3) dentro de um trilho em grid, e a
// porcentagem de item de grid resolve contra a área da coluna (que já
// é a largura do cartão), não contra o trilho. Mesma classe no
// Descobrir e no Para você da home.
test('Cartão de sugestão ocupa a coluna inteira do trilho', async () => {
  const [loop, app] = await Promise.all([web('loop.css'), web('app.js')]);
  assert.ok(!loop.includes('calc((100% - 24px)/3)'),
    'largura que dividia a coluna do trilho por 3 voltou');
  assert.match(loop, /\.poster-rail \.rec-card-wrap\{width:100%;min-width:0\}/);
  assert.ok(!loop.includes('.poster-rail .rec-card-wrap{width:180px}'),
    'teto fixo do wrap no trilho voltou');
  // Feedback empilhado e legível, alinhado embaixo entre os cartões.
  assert.match(loop, /\.card-feedback\{display:flex;flex-direction:column;gap:6px;margin-top:auto\}/);
  // Selo de estado numa linha só na largura real do cartão.
  assert.match(loop, /\.poster-rail \.viewing-ribbon\{[^}]*white-space:nowrap/);
  // Motivo igual ao título da prateleira não se repete no cartão.
  assert.match(app, /reason\.hidden=shelf\.title===item\.recommendationReason/);
  assert.match(loop, /\.recommendation-reason\[hidden\]\{display:none\}/);
});

// Pedido do Helber (2026-12-21/22): refinar abre outra lista, separada
// das sugestões do CENA — desde a 0.28.53 quem refina é a Alberta, no
// aparelho, e o Gemini só entra de reserva para fechar o piso de seis.
test('Escolhas da Alberta ficam em lista separada das sugestões do CENA', async () => {
  const [app, editorial] = await Promise.all([web('app.js'), web('editorial.css')]);
  assert.match(app, /id="cena-similar"[^>]*>.*Sugestões do CENA/s);
  assert.match(app, /id="alberta-similar"[^>]*hidden>.*Escolhas da Alberta/s);
  assert.match(app, /id="alberta-grid"/);
  assert.match(app, /Refinar com a Alberta/);
  const online = app.slice(app.indexOf("if(useLocal==='online')"), app.indexOf('if(useLocal===true'));
  assert.match(online, /refineWithAlberta\(result/);
  assert.match(online, /paintSimilar\(panel,\{\.\.\.result,items:refined\.items,albertaSummary:refined\.summary\},false,'alberta'\)/);
  assert.ok(!online.includes('mergeRefinement'), 'Refinar voltou a misturar complementos do CENA');
  assert.match(editorial, /#similar-panel \.alberta-similar\{/);
});

// Pedidos do Helber (2026-12-22, fotos 0.28.50): botão direto pra incluir
// em Quero assistir nas duas listas, sem abrir a ficha.
test('sugestões do CENA e da Alberta têm botão direto Quero assistir com estado', async () => {
  const [app, editorial] = await Promise.all([web('app.js'), web('editorial.css')]);
  assert.match(app, /similarWatchButton\(item\)/);
  assert.match(app, /\+ Quero assistir/);
  assert.match(app, /✓ Na sua lista/);
  assert.match(app, /✓ Já assistiu/);
  assert.match(app, /save\(item,'watchlist'\)/);
  assert.match(editorial, /#similar-panel \.similar-watch\{/);
  assert.match(editorial, /similar-watch-shine/);
});

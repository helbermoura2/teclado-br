"""Validate the delivered APK, not just source files in the checkout."""
import json
import os
import subprocess
import sys
from pathlib import Path
from zipfile import ZipFile

apk = Path(sys.argv[1])
with ZipFile(apk) as archive:
    index = archive.read('assets/index.html').decode()
    app = archive.read('assets/app.js').decode()
    version = json.loads(Path('web/version.json').read_text())
    assert json.loads(archive.read('assets/version.json')) == version
    assert 'assets/view-components.js' in archive.namelist()
    assert all(archive.read(f'assets/fonts/{font}.woff2')[:4] == b'wOF2' for font in ('manrope', 'playfair-display'))
    assert 'assets/brand-mark.png' in archive.namelist()
    # Logo contract (0.28.35, restored in 0.28.37): animated loop by
    # default in header and Home emblem, still only under reduced-motion,
    # brand-mark.png as the <img> fallback. Never a bare still header.
    picture = ('<picture><source media="(prefers-reduced-motion: reduce)" '
               'srcset="brand-still.webp"><source type="image/webp" '
               'srcset="brand-loop.webp"><img src="brand-mark.png" alt=""></picture>')
    assert picture in index, 'Header logo must animate (loop), still only in reduced-motion'
    assert picture in app, 'Home emblem logo must animate (loop), still only in reduced-motion'
    assert '<img src="brand-still.webp"' not in index and '<img src="brand-still.webp"' not in app
    assert 'min-width: 700px' not in app
    animation = archive.read('assets/brand-loop.webp')
    assert animation[:4] == b'RIFF' and animation[8:12] == b'WEBP'
    loop = animation.index(b'ANIM')
    assert animation[loop + 12:loop + 14] == b'\x00\x00'
    assert archive.read('assets/brand-still.webp')[8:12] == b'WEBP'
    assert 'assets/online-ai.js' in archive.namelist()
    # Alberta no Refinar (0.28.53): curadoria local embarcada, Gemini reserva.
    assert 'assets/alberta-refine.js' in archive.namelist()
    assert 'assets/alberta-cena.css' in archive.namelist() and 'alberta-cena.css' in index
    assert 'assets/alberta-cena.js' in archive.namelist() and 'albertaCenaHTML' in archive.read('assets/alberta-cena.js').decode()
    assert 'assets/bertimbau.js' in archive.namelist() and 'bertimbauScore' in archive.read('assets/bertimbau.js').decode()
    assert 'bertimbau.js' in archive.read('assets/similar.js').decode()
    assert 'data:image/webp;base64,' in archive.read('assets/alberta-cena.js').decode()
    # Alberta viva (0.28.57): clipe aprovado em loop, voz oficial dela,
    # memoria das listas e presenca nos stories, tudo embarcado.
    alberta_js = archive.read('assets/alberta-cena.js').decode()
    assert 'data:video/mp4;base64,' in alberta_js and 'data:audio/mpeg;base64,' in alberta_js
    assert 'Ouvir a Alberta' in alberta_js and 'albertaApresenta' in alberta_js
    assert "media-src 'self' data: blob:" in index, 'CSP precisa liberar video e voz embutidos'
    assert 'albertaMemoria' in app and 'ultimoAssistido' in app
    assert 'story-alberta' in archive.read('assets/story-editor.js').decode()
    assert 'storyAlberta' in archive.read('assets/story-layout.js').decode()
    assert 'refineWithAlberta' in archive.read('assets/alberta-refine.js').decode()
    assert 'Escolhas da Alberta' in app and 'Refinar com a Alberta' in app
    assert 'Escolhas do Gemini' not in app
    assert 'assets/title-aliases.js' in archive.namelist()
    assert 'assets/cover-reading.js' in archive.namelist()
    assert 'camera-reading' in app
    assert 'enrichCameraTitle' in app and 'findTitleAliases' in archive.read('assets/title-aliases.js').decode()
    assert 'camera-ai-action' in app and 'analyzeCameraOnline' in app
    assert '/api/ai/identify-cover' in archive.read('assets/online-ai.js').decode()
    assert 'assets/recent-watches.js' in archive.namelist()
    assert 'assets/brand-wordmark.svg' in archive.namelist()
    assert 'CENA IA, início' in index
    assert '<h1>Descubra pelo <span>olhar.</span></h1>' in app and 'id="pick-image"' in app
    assert 'scan-ai-preferences' in app and 'camera-ai-auto' in app, 'Gemini settings must be available in CENA Vision'
    assert 'assets/editorial.css' in archive.namelist()
    # Rodada 2 (0.28.39): sistema visual fechado embarcado — tokens oklch
    # num :root só e subset Remix vendorizado com licença, sem CDN.
    assert 'assets/tokens.css' in archive.namelist()
    assert 'oklch(' in archive.read('assets/tokens.css').decode()
    assert 'tokens.css' in index and index.index('tokens.css') < index.index('styles.css')
    assert 'assets/icons.js' in archive.namelist()
    assert 'Remix Icon v4.8.0' in archive.read('assets/icons.js').decode()
    assert 'Apache License' in archive.read('assets/icons/LICENSE-remixicon.txt').decode()
    assert 'CENA Vision' in archive.read('assets/editorial.css').decode(), 'The new design must be included in the signed APK'
    # Home viva (0.28.40): camada de movimento embarcada e ligada no index.
    assert 'assets/home.css' in archive.namelist()
    assert 'home.css' in index and index.index('editorial.css') < index.index('home.css')
    assert 'prefers-reduced-motion' in archive.read('assets/home.css').decode()
    # Ficha reorganizada (0.28.42): camada da ficha embarcada e ligada.
    assert 'assets/detail.css' in archive.namelist()
    assert 'detail.css' in index and index.index('home.css') < index.index('detail.css')
    assert 'detail-footer' in archive.read('assets/detail.css').decode()
    assert 'justwatch.com/br/busca' in archive.read('assets/availability.js').decode()
    # Estados completos (0.28.43): camada embarcada e ligada no index.
    assert 'assets/states.css' in archive.namelist()
    assert 'states.css' in index and index.index('detail.css') < index.index('states.css')
    assert 'toast-undo' in archive.read('assets/states.css').decode()
    assert 'assets/states.js' in archive.namelist()
    assert 'TOAST_UNDO_MS' in archive.read('assets/states.js').decode()
    # Descobrir editorial (0.28.45): camada e agrupamento embarcados.
    assert 'assets/discover.css' in archive.namelist()
    assert 'discover.css' in index and index.index('states.css') < index.index('discover.css')
    assert 'top-rank' in archive.read('assets/discover.css').decode()
    assert 'assets/discover.js' in archive.namelist()
    assert 'groupRecommendations' in archive.read('assets/discover.js').decode()
    # Loop da IA + Capturar (0.28.46): camada e contratos embarcados.
    assert 'assets/loop.css' in archive.namelist()
    assert 'loop.css' in index and index.index('discover.css') < index.index('loop.css')
    assert 'card-feedback' in archive.read('assets/loop.css').decode()
    assert 'applyCardFeedback' in archive.read('assets/feedback.js').decode()
    assert 'mostProbable' in archive.read('assets/identify-cover.js').decode()
    assert 'cena.cover-veto.v1' in archive.read('assets/capture-memory.js').decode()
    # Retrospectiva + Stories + movimento fino (0.28.47).
    assert 'assets/retro.css' in archive.namelist()
    assert 'retro.css' in index and index.index('loop.css') < index.index('retro.css')
    assert 'recap-kpi-grid' in archive.read('assets/retro.css').decode()
    assert 'Seu ano em cena' in archive.read('assets/retrospective.js').decode()
    assert 'story-rating-scale' in archive.read('assets/story-editor.js').decode()
    identification = archive.read('assets/identify-cover.js').decode()
    assert 'compareCovers' in app and 'coverInput(result)' in app
    assert 'result.title' in identification and 'result.phrases' in identification
    assert '<textarea id="scan-query"' in app
    assert 'assets/models/clip-vision.onnx' not in archive.namelist(), 'Visual model must be an optional download.'
    story = archive.read('assets/story-editor.js').decode()
    for module in ['app-storage','backup','collections','feedback','calendar','retrospective','sync-summary','taste-features','vision-model-panel','similarity-criteria','series-continuity','nuvio-series']:
        assert 'assets/'+module+'.js' in archive.namelist()
    assert not any('photo.base64' in name for name in archive.namelist()), 'Private test photos must never ship in the app.'
    assert 'assets/artwork.js' in archive.namelist()
    assert 'assets/recommendations.js' in archive.namelist()
    assert 'assets/profile-stats.js' in archive.namelist()
    assert 'assets/series-view.js' in archive.namelist()
    assert 'data-tab="discover"' in index
    assert index.count('data-tab=') == 5
    assert 'assets/story-artwork.js' in archive.namelist()
    assert 'assets/story-layout.js' in archive.namelist()
    layout = archive.read('assets/story-layout.js').decode()
    assert 'drawFogParticles' in layout and 'const titleWidth=width-24' in layout
    assert "layoutVersion='31'" in layout
    assert 'Story cinematográfico' in story
    assert 'assets/story-metadata.js' in archive.namelist()
    assert 'id="story-rating"' in story and 'id="story-title"' in story
    assert "id=\"share-story\" disabled" in story
    assert 'assets/stremio-panel.js' in archive.namelist()
    assert 'assets/stremio-import.js' in archive.namelist()
    assert 'trakt-state.js' in '\n'.join(archive.namelist())
    assert '1080' in story and '1920' in story and 'Salvar imagem PNG' in story
    assert 'assets/home-feed.js' in archive.namelist()
    assert 'brand-triangle' in index and 'resume-dismiss' in app
    assert 'assets/watch-history.js' in archive.namelist()
    assert 'profile-shortcut' in index and 'id="history-year"' in app
    assert 'assets/nuvio-state.js' in archive.namelist() and 'assets/nuvio-panel.js' in archive.namelist()
    assert 'CenaNuvioResult' in app and 'Continuar assistindo' in app
    assert 'assets/ratings.js' in archive.namelist()
    assert 'data-rating-key' in app
    assert 'assets/similar.js' in archive.namelist() and 'assets/local-ai.js' in archive.namelist()
    assert 'id="similar-titles"' in app
    assert not any(name.endswith('.gguf') for name in archive.namelist())
    assert archive.getinfo('lib/arm64-v8a/libcenallm.so').file_size > 1000000
    assert all(name.split('/')[1]=='arm64-v8a' for name in archive.namelist() if name.startswith('lib/') and name.endswith('.so'))
    assert apk.stat().st_size < 65_000_000, 'Mobile APK should exclude emulator ABIs and unused symbols'
    print('APK size bytes:',apk.stat().st_size)
    for entry in sorted(archive.infolist(),key=lambda value:value.file_size,reverse=True)[:10]: print('APK component:',entry.filename,'bytes:',entry.file_size,'stored:',entry.compress_size)
    assert 'assets/licenses/llama.cpp.txt' in archive.namelist()
    model = json.loads(archive.read('assets/models/model-info.json'))
tools = sorted(Path(os.environ['ANDROID_HOME']).glob('build-tools/*/aapt'))
assert tools
badging_lines = subprocess.check_output([str(tools[-1]), 'dump', 'badging', str(apk)], text=True).splitlines()
badging = badging_lines[0]
assert "application-label:'CENA IA'" in badging_lines
expected_package = sys.argv[2] if len(sys.argv)>2 else "app.cena.mobile"
assert expected_package in {"app.cena.mobile","app.cena.mobile.next"}
assert f"name='{expected_package}'" in badging
assert f"versionName='{version['name']}'" in badging and f"versionCode='{version['code']}'" in badging
assert any('application-icon' in line for line in badging_lines), 'Launcher icon must be packaged.'
print('Verified packaged APK:', badging, 'model bytes:', model['size'])


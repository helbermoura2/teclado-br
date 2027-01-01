import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {albertaCenaHTML,albertaCenaImagem,albertaCenaVideo} from '../web/alberta-cena.js';
import {renderStory,storyLayout} from '../web/story-layout.js';

test('Alberta viva: clipe aprovado em loop suave, voz dela e falas trocando',()=>{
  const html=albertaCenaHTML('home','',{assistidos:12,quero:3,ultimoAssistido:'Duna',proximo:'Anora'});
  assert.match(html,/<video[^>]*autoplay muted loop playsinline/);
  assert.match(html,/data:video\/mp4;base64,/);
  assert.match(html,/Ouvir a Alberta/);
  assert.match(html,/Você assistiu Duna/);
  assert.match(html,/Anora está esperando o play/);
  assert.match(html,/12 assistidos e 3 querendo assistir/);
  assert.ok(albertaCenaVideo().startsWith('data:video/mp4;base64,'));
  assert.ok(albertaCenaImagem().startsWith('data:image/webp;base64,'));
});

test('Alberta no Refinar apresenta pelo título escolhido, sem injeção',()=>{
  const html=albertaCenaHTML('refinar','<b>Duna</b>');
  assert.match(html,/Vou refinar a partir de &lt;b&gt;Duna&lt;\/b&gt;/);
  assert.match(html,/pelo menos seis novos/);
});

test('Alberta nos stories: mesma cara, inteira e dentro da área segura',()=>{
  const images=[];
  const ctx={font:'44px sans-serif',measureText(text){return{width:Array.from(text).length*(Number(this.font.match(/(\d+)px/)?.[1])||44)*.54};},
    createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}}),
    fillRect(){},save(){},restore(){},drawImage:(...args)=>images.push(args),beginPath(){},roundRect(){},
    ellipse(){},fill(){},stroke(){},clip(){},fillText(){},moveTo(){},lineTo(){},closePath(){}};
  const canvas={dataset:{},getContext:()=>ctx};
  const alberta={width:480,height:1153};
  renderStory(canvas,{title:'Duna',caption:'Uma opinião completa e bastante longa para conferir o espaço.',rating:'8,48',alberta});
  assert.equal(canvas.dataset.storyAlberta,'1');
  const draw=images.find(([asset])=>asset===alberta);
  assert.ok(draw,'Alberta desenhada no story');
  const [,x,y,w,h]=draw;
  assert.ok(x>=storyLayout.safe.left&&x+w<=storyLayout.safe.right,'dentro da largura segura');
  assert.ok(y>=storyLayout.safe.top&&y+h<=storyLayout.safe.bottom,'dentro da altura segura');
  assert.ok(Math.abs(w/h-480/1153)<0.01,'sem deformar o corpo');
});

test('Presença completa ligada no app real: memória, apresentação e story',async()=>{
  const [app,editor]=await Promise.all([
    readFile(new URL('../web/app.js',import.meta.url),'utf8'),
    readFile(new URL('../web/story-editor.js',import.meta.url),'utf8')]);
  assert.match(app,/albertaMemoria\(\)/);
  assert.match(app,/albertaApresenta\(panel,`Minha primeira escolha:/);
  assert.match(editor,/id="story-alberta"/);
  assert.match(editor,/share-story-video/);
});

test('Alberta toca no aparelho: CSP libera midia embutida e WebView nao exige toque', async () => {
  const [index, server, main] = await Promise.all([
    readFile(new URL('../web/index.html', import.meta.url), 'utf8'),
    readFile(new URL('../server/app.mjs', import.meta.url), 'utf8'),
    readFile(new URL('../android/app/src/main/java/app/cena/MainActivity.kt', import.meta.url), 'utf8')]);
  assert.match(index, /media-src 'self' data: blob:/, 'index libera video e voz embutidos');
  assert.match(server, /media-src 'self' data: blob:/, 'servidor libera video e voz embutidos');
  assert.match(main, /mediaPlaybackRequiresUserGesture = false/, 'clipe mudo em loop toca sem toque');
});

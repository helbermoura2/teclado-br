import {icon} from './icons.js';
import {renderStory,parseStoryRating,constrainStoryLogo,storyCaptionLimit} from './story-layout.js';
import {storyMetadata} from './story-metadata.js';
import {storyAvailability} from './availability.js';
import {loadStoryPoster,loadCanvasImage} from './story-artwork.js';
import {albertaCenaImagem,albertaCenaVideo} from './alberta-cena.js';
export function createStoryEditor({$,escape,storage,getItems,native,artworkResolver,persistArtwork,toast,wireStreaming}){
return async function story(item) {
  const items=getItems();
  $('#story-editor').innerHTML = `<div class="story"><h3>Story cinematográfico · CENA IA</h3><p id="story-status" role="status" data-state="loading">Carregando a capa…</p><div class="story-preview"><canvas id="story-canvas" width="1080" height="1920" aria-label="Prévia do Story"></canvas></div><button class="secondary" id="story-logo-move" type="button" aria-expanded="false" aria-controls="story-logo-controls">Posicionar logo</button><div id="story-logo-controls" hidden><p class="muted">Toque ou arraste na prévia para mover o logo.</p><label for="story-logo-x">Horizontal</label><input id="story-logo-x" type="range" min="32" max="555"><label for="story-logo-y">Vertical</label><input id="story-logo-y" type="range" min="35" max="1790"><button class="secondary" id="story-logo-reset" type="button">Restaurar posição</button></div><p id="story-availability" data-stream-key="${escape(item.type+':'+item.id)}" class="muted" role="status"></p><label class="story-toggle" for="story-alberta"><input id="story-alberta" type="checkbox" checked><span class="story-switch" aria-hidden="true"></span>Alberta do CENA no story</label><label class="story-toggle" for="story-include"><input id="story-include" type="checkbox" checked><span class="story-switch" aria-hidden="true"></span>Incluir onde assistir</label>${item.type==='movie'?'<label class="story-toggle"><input id="story-cinema" type="checkbox"><span class="story-switch" aria-hidden="true"></span>Assisti no cinema e ainda está em cartaz</label>':''}<label for="story-title">Título do Story</label><input id="story-title" value="${escape(item.name)}" maxlength="180"><div class="story-rating-head"><label for="story-rating">Sua nota (opcional, de 0 a 10)</label><span class="story-rating-value" id="story-rating-value" aria-hidden="true">${icon('star-line',18)}<strong>Sem nota</strong></span></div><input id="story-rating-scale" type="range" min="0" max="10" step="0.01" value="0" aria-label="Escala da nota, de 0 a 10 com duas casas decimais"><div class="story-rating-ticks" aria-hidden="true"><span>0</span><span>2</span><span>4</span><span>6</span><span>8</span><span>10</span></div><div class="story-rating-row"><input id="story-rating" inputmode="decimal" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Ex.: 8,48" maxlength="12"><button class="secondary" id="story-rating-clear" type="button">Sem nota</button></div><p id="story-rating-error" class="error" hidden>Use uma nota de 0 a 10, com até duas casas decimais.</p><fieldset class="story-frames"><legend>Moldura do Story</legend><div class="story-frame-options">${[['classica','Clássica'],['dourada','Dourada'],['roxa','Roxa']].map(([value,label])=>`<button class="story-frame-option" type="button" data-story-frame="${value}" aria-pressed="${value==='classica'}"><span class="story-frame-thumb frame-${value}" aria-hidden="true"></span>${label}</button>`).join('')}</div></fieldset><label for="story-caption">Sua opinião</label><textarea rows="3" id="story-caption" maxlength="${storyCaptionLimit}" placeholder="Escreva sua resenha: ela aparecerá na imagem."></textarea><p id="story-caption-count" class="muted"></p><div class="story-export"><button class="primary wide" id="share-story" disabled>${icon('share-forward-line')} Compartilhar imagem</button><button class="secondary wide" id="share-story-video" disabled>${icon('play-line')} Compartilhar story em vídeo com a Alberta</button><button class="secondary wide" id="save-story" disabled>${icon('download-line')} Salvar imagem PNG</button></div><div class="actions"><button class="secondary" id="retry-story" hidden>Tentar carregar capa</button><button class="secondary" id="story-without-poster" hidden>Continuar sem capa</button></div><p class="muted">A imagem será exportada em 1080 × 1920, com sua nota, resenha e serviços disponíveis no Brasil.</p></div>`;
  const canvas=$('#story-canvas'),caption=$('#story-caption'),title=$('#story-title'),rating=$('#story-rating'),ratingError=$('#story-rating-error');
  let brandMark=null,brandWordmark=null,mist=null;
  const mistAsset=loadCanvasImage('story-mist.png').then(asset=>{mist=asset;}).catch(()=>{});
  const brandAssets=Promise.all(['brand-mark.png','brand-wordmark.svg'].map(src=>new Promise((resolve,reject)=>{const asset=new Image();asset.onload=()=>resolve(asset);asset.onerror=()=>reject(Error('Não consegui carregar a marca do CENA. Tente novamente.'));asset.src=src;}))).then(([mark,wordmark])=>{brandMark=mark;brandWordmark=wordmark;});
  let albertaImg=null,albertaVideoEl=null;const albertaAsset=new Promise(resolve=>{const asset=new Image();asset.onload=()=>{albertaImg=asset;resolve();};asset.onerror=()=>resolve();asset.src=albertaCenaImagem();});
  let image=null,metadata={title:item.name,originalTitle:item.originalName||'',year:item.year||''},ready=false;
  const notesKey='cena.story.notes.v1',noteId=`${item.type}:${item.id}`;
  let notes={};try{notes=JSON.parse(storage.getItem(notesKey)||'{}');}catch{}
  if(!notes||typeof notes!=='object'||Array.isArray(notes))notes={};
  if(notes[noteId]){caption.value=String(notes[noteId].caption||'').slice(0,storyCaptionLimit);rating.value=String(notes[noteId].rating??'');if(notes[noteId].title)title.value=String(notes[noteId].title).slice(0,180);}
  let logoPosition=constrainStoryLogo(notes[noteId]?.logoPosition);
  let storyFrame=['classica','dourada','roxa'].includes(notes[noteId]?.frame)?notes[noteId].frame:'classica';
  const ratingScale=$('#story-rating-scale'),ratingValue=$('#story-rating-value strong');
  const formatRating=value=>value.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
  const syncRatingScale=()=>{
    const score=parseStoryRating(rating.value);
    if(score!==null)ratingScale.value=String(score);
    ratingScale.style.setProperty('--rating-fill',((score??0)*10)+'%');
    ratingValue.textContent=score===null?'Sem nota':formatRating(score)+' / 10';
    ratingValue.closest('.story-rating-value').classList.toggle('has-rating',score!==null);
  };
  let availability=[],providerData;
  const providerIcons=new Map(),requestedLogos=new Set();
  const cinemaCheckbox=$('#story-cinema');
  if(cinemaCheckbox)cinemaCheckbox.checked=notes[noteId]?.watchedInCinema===true;
  const albertaCheckbox=$('#story-alberta');if(albertaCheckbox)albertaCheckbox.checked=notes[noteId]?.alberta!==false;
  let editedTitle=Boolean(notes[noteId]?.title);
  const validRating=()=>rating.value.trim()===''||parseStoryRating(rating.value)!==null;
  const draw=()=>{
    const layout=renderStory(canvas,{image,title:title.value.trim()||metadata.title,originalTitle:metadata.originalTitle,year:metadata.year,type:item.type,caption:caption.value,rating:rating.value,brandMark,brandWordmark,providerIcons,mist,logoPosition,availability:$('#story-include').checked?availability:[],frame:storyFrame,alberta:albertaCheckbox?.checked?(albertaVideoEl||albertaImg):null});
    $('#story-caption-count').textContent=`${caption.value.length} / ${storyCaptionLimit} caracteres${layout.opinionTruncated?' · O final do texto ficou fora do PNG.':''}`;
    ratingError.hidden=validRating();syncRatingScale();
    if($('#share-story')){$('#share-story').disabled=!ready||!validRating();$('#save-story').disabled=!ready||!validRating();const vb=$('#share-story-video');if(vb)vb.disabled=!ready||!validRating()||typeof MediaRecorder==='undefined'||typeof canvas.captureStream!=='function';}
  };
  const remember=()=>{notes[noteId]={caption:caption.value,rating:rating.value,title:editedTitle?title.value:'',logoPosition,frame:storyFrame,watchedInCinema:cinemaCheckbox?.checked===true,alberta:albertaCheckbox?.checked!==false,at:Date.now()};try{storage.setItem(notesKey,JSON.stringify(Object.fromEntries(Object.entries(notes).sort((a,b)=>(b[1].at||0)-(a[1].at||0)).slice(0,200))));}catch{}};
  caption.oninput=rating.oninput=()=>{draw();remember();};
  ratingScale.oninput=()=>{rating.value=formatRating(Number(ratingScale.value));draw();remember();};
  $('#story-rating-clear').onclick=()=>{rating.value='';draw();remember();rating.focus();};
  for(const option of document.querySelectorAll('[data-story-frame]')){
    option.setAttribute('aria-pressed',String(option.dataset.storyFrame===storyFrame));
    option.onclick=()=>{storyFrame=option.dataset.storyFrame;for(const other of document.querySelectorAll('[data-story-frame]'))other.setAttribute('aria-pressed',String(other===option));draw();remember();};
  }title.oninput=()=>{editedTitle=true;draw();remember();};
  const move=$('#story-logo-move'),controls=$('#story-logo-controls');
  const horizontal=$('#story-logo-x'),vertical=$('#story-logo-y');
  const setLogo=position=>{
    logoPosition=constrainStoryLogo(position);
    horizontal.value=logoPosition.x;vertical.value=logoPosition.y;
    draw();
  };
  horizontal.value=logoPosition.x;vertical.value=logoPosition.y;
  move.onclick=()=>{
    controls.hidden=!controls.hidden;
    move.setAttribute('aria-expanded',String(!controls.hidden));
    canvas.classList.toggle('story-logo-moving',!controls.hidden);
    move.textContent=controls.hidden?'Posicionar logo':'Concluir posição';
  };
  horizontal.oninput=vertical.oninput=()=>{setLogo({x:Number(horizontal.value),y:Number(vertical.value)});remember();};
  $('#story-logo-reset').onclick=()=>{setLogo();remember();};
  let pointer=null,logoFrame=0;
  const moveLogoTo=(event,savePosition=false)=>{
    const rect=canvas.getBoundingClientRect();
    const position={x:(event.clientX-rect.left)*1080/rect.width-246,y:(event.clientY-rect.top)*1920/rect.height-44};
    cancelAnimationFrame(logoFrame);
    logoFrame=requestAnimationFrame(()=>{if(canvas.isConnected){setLogo(position);if(savePosition)remember();}});
  };
  canvas.onpointerdown=event=>{
    if(controls.hidden||pointer!==null||event.button!==0)return;
    pointer=event.pointerId;canvas.setPointerCapture(pointer);moveLogoTo(event);
  };
  canvas.onpointermove=event=>{if(event.pointerId===pointer)moveLogoTo(event);};
  canvas.onpointerup=event=>{if(event.pointerId===pointer){moveLogoTo(event,true);pointer=null;}};
  canvas.onlostpointercapture=()=>{pointer=null;};
  const providerNode=$('#story-availability');
  providerNode.onCenaAvailability=(value,configured)=>{
    providerData=value;
    availability=storyAvailability(value,cinemaCheckbox?.checked===true);
    providerNode.textContent=availability.length?'Serviços no Brasil · TMDB / JustWatch':value?'Nenhum serviço de streaming confirmado no Brasil.':!configured?'Conecte o TMDB em Perfil para consultar serviços.':'Consultando serviços no Brasil…';
    for(const [name,path] of Object.entries({...value?.providerLogos,...(value?.name&&value?.logo?{[value.name]:value.logo}:{})})){
      if(!/^\/[A-Za-z0-9_.-]{1,120}\.png$/.test(path)||requestedLogos.has(name))continue;
      if(!availability.some(row=>row.includes(name)))continue;
      requestedLogos.add(name);
      loadCanvasImage('https://image.tmdb.org/t/p/w92'+path).then(asset=>{
        if(!canvas.isConnected)return;
        providerIcons.set(name,asset);draw();
      }).catch(()=>{});
    }
    draw();
  };
  if(cinemaCheckbox)cinemaCheckbox.onchange=()=>{
    availability=storyAvailability(providerData,cinemaCheckbox.checked);
    draw();remember();
  };
  $('#story-include').onchange=draw;
  if(albertaCheckbox)albertaCheckbox.onchange=()=>{draw();remember();};
  albertaAsset.then(()=>{if(canvas.isConnected)draw();});
  wireStreaming();
  storyMetadata(item).then(value=>{
    if(!canvas.isConnected)return;
    metadata=value;if(!editedTitle)title.value=value.title;draw();
  }).catch(()=>{});
  draw();
  const status=$('#story-status'),share=$('#share-story'),save=$('#save-story'),retry=$('#retry-story'),without=$('#story-without-poster');
  const enable=()=>{ready=true;draw();};
  const prepare=async()=>{
    ready=false;share.disabled=true;save.disabled=true;retry.hidden=true;without.hidden=true;status.dataset.state='loading';status.textContent='Carregando a capa…';
    try{
      const [result]=await Promise.all([loadStoryPoster(item,{bridge:window.CenaAndroid,resolveArtwork:value=>artworkResolver.resolve(value)}),brandAssets,mistAsset]);
      if(!canvas.isConnected)return;
      image=result.image;draw();
      // Verify exportability before offering save/share, including in web previews.
      canvas.toDataURL('image/png');canvas.dataset.posterLoaded='true';
      if(result.sourceUrl)persistArtwork(item,result.sourceUrl);
      status.dataset.state='ready';status.textContent='Capa pronta para compartilhar.';enable();
    }catch(error){
      if(!canvas.isConnected)return;
      image=null;canvas.width=1080;canvas.height=1920;draw();canvas.dataset.posterLoaded='false';
      status.dataset.state='error';status.textContent=error.message||'Não consegui preparar a capa.';retry.hidden=false;without.hidden=false;
    }
  };
  retry.onclick=prepare;
  without.onclick=async()=>{try{await Promise.all([brandAssets,mistAsset]);status.dataset.state='title-only';status.textContent='Você escolheu compartilhar apenas o título.';without.hidden=true;enable();}catch(error){status.dataset.state='error';status.textContent=error.message;}};
  Promise.all([document.fonts?.load('800 88px "Playfair Display"'),document.fonts?.load('800 62px Manrope'),document.fonts?.load('400 33px Manrope')]).then(()=>{if(canvas.isConnected)draw();}).catch(()=>{});
  prepare();
  const busyStory=(button,label)=>{const original=button.innerHTML;button.disabled=true;button.setAttribute('aria-busy','true');button.innerHTML=`<span>${label}</span>`;return ok=>{button.removeAttribute('aria-busy');button.innerHTML=ok?`<span>${icon('check-line')} Pronto</span>`:original;setTimeout(()=>{if(button.isConnected){button.innerHTML=original;button.disabled=false;}},900);};};
  $('#save-story').onclick = () => {
    if(save.disabled)return;
    const doneBusy=busyStory(save,'Gerando imagem…');
    try { if(native && typeof window.CenaAndroid.saveStory==='function') window.CenaAndroid.saveStory(canvas.toDataURL('image/png').split(',')[1]);
      else { const link=document.createElement('a'); link.href=canvas.toDataURL('image/png'); link.download='CENA-Story.png'; link.click(); }
      doneBusy(true);
    } catch { doneBusy(false); toast('Não consegui salvar o card. Tente outra imagem.'); }
  };
  $('#share-story').onclick = async () => {
    if(share.disabled)return;
    const doneBusy=busyStory(share,'Gerando imagem…');
    try {
      if (native) { window.CenaAndroid.shareStory(canvas.toDataURL('image/png').split(',')[1]); doneBusy(true); return; }
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw Error('Não foi possível gerar a imagem.');
      const file = new File([blob], 'cena-story.png', { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: item.name });
      else { const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'cena-story.png'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); toast('Imagem salva. Abra o Instagram para publicar.'); }
      doneBusy(true);
    } catch (error) { doneBusy(error.name==='AbortError'); if (error.name !== 'AbortError') toast('Não foi possível compartilhar a imagem. Tente novamente.'); }
  };
  const videoButton=$('#share-story-video');
  if(videoButton)videoButton.onclick=async()=>{
    if(videoButton.disabled)return;
    const doneBusy=busyStory(videoButton,'Gravando story em vídeo…');
    try{
      albertaVideoEl=document.createElement('video');
      albertaVideoEl.src=albertaCenaVideo();albertaVideoEl.muted=true;albertaVideoEl.loop=true;albertaVideoEl.playsInline=true;
      await albertaVideoEl.play();
      const stream=canvas.captureStream(24);
      const mime=['video/mp4','video/webm;codecs=vp9','video/webm'].find(m=>MediaRecorder.isTypeSupported(m))||'';
      const recorder=new MediaRecorder(stream,mime?{mimeType:mime,videoBitsPerSecond:6000000}:{videoBitsPerSecond:6000000});
      const chunks=[];recorder.ondataavailable=event=>{if(event.data.size)chunks.push(event.data);};
      const stopped=new Promise(resolve=>{recorder.onstop=resolve;});
      recorder.start(250);
      const inicio=performance.now();
      await new Promise(resolve=>{const frame=()=>{draw();if(performance.now()-inicio<8000&&canvas.isConnected)requestAnimationFrame(frame);else resolve();};frame();});
      recorder.stop();await stopped;
      albertaVideoEl.pause();albertaVideoEl=null;draw();
      const type=recorder.mimeType||mime||'video/webm';
      const blob=new Blob(chunks,{type});
      const ext=type.includes('mp4')?'mp4':'webm';
      const file=new File([blob],'cena-story-alberta.'+ext,{type});
      if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file],title:item.name});
      else{const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Story em vídeo salvo. Abra o Instagram para publicar.');}
      doneBusy(true);
    }catch(error){albertaVideoEl=null;draw();doneBusy(error.name==='AbortError');if(error.name!=='AbortError')toast('Não foi possível gravar o story em vídeo. O PNG continua disponível.');}
  };
  canvas.closest('.story').scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth', block: 'start' });
}
}

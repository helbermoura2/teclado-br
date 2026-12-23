import {parseCoverReading} from './cover-reading.js';
const DEFAULT_URL='https://cena-ia.terrestre.workers.dev';
export function createOnlineAI(storage,{fetcher=fetch,bridge}={}){
 const key='cena.online-ai.v1';
 const vault=typeof bridge?.geminiConfig==='function'&&typeof bridge?.saveGeminiConfig==='function';
 const legacy=()=>{try{return JSON.parse(storage.getItem(key)||'null');}catch{return null;}};
 const read=()=>{
  if(!vault)return legacy();
  try{
   const config=JSON.parse(bridge.geminiConfig());
   if(config?.token&&config.url)return config;
   if(config?.error)return null;
   const old=legacy();
   if(old?.token&&old.url&&bridge.saveGeminiConfig(JSON.stringify(old))){
    storage.setItem(key,'null');
    return old;
   }
  }catch{}
  return null;
 };
 const store=value=>{
  if(!vault){storage.setItem(key,JSON.stringify(value));return;}
  if(!bridge.saveGeminiConfig(JSON.stringify(value)))throw Error('Não consegui salvar a conexão no armazenamento protegido do Android.');
  storage.setItem(key,'null');
 };
 let retryAt=0;
 const rateMessage=()=>`Limite do Gemini atingido. Tente novamente em cerca de ${Math.max(1,Math.ceil((retryAt-Date.now())/60000))} min.`;
 const checkRate=()=>{if(retryAt>Date.now())throw Error(rateMessage());};
 const checkResponse=response=>{
  if(response.status!==429)return;
  const hint=response.headers.get('Retry-After')||'';
  const seconds=/^\d{1,8}$/.test(hint)?Number(hint):Math.ceil((Date.parse(hint)-Date.now())/1000);
  retryAt=Date.now()+(Number.isFinite(seconds)&&seconds>0?seconds:60)*1000;
  throw Error(rateMessage());
 };
 const origin=value=>{const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.pathname!=='/')throw Error('Use apenas a origem HTTPS do Worker.');return url.origin;};
 const compact=x=>({id:x.id,type:x.type,name:String(x.name||'').slice(0,160),year:String(x.year||'').slice(0,4),description:String(x.plot||x.description||'').slice(0,1800)});
 const api={
 configured:()=>Boolean(read()?.url&&read()?.token),
 save(url,token){const value=String(token||'').trim();if(!value.length||value.length>512||/[\r\n]/.test(value)||value==='CENA_AI_ACCESS_TOKEN')throw Error('Copie o valor completo de CENA_AI_ACCESS_TOKEN salvo na Cloudflare, não o nome da variável.');if(/^AIza/.test(value))throw Error('Este campo usa o token do CENA. A chave Gemini fica no secret GEMINI_API_KEY da Cloudflare.');store({url:origin(url),token:value});},
 remove(){store(null);},
 async select(result,query=''){
 checkRate();
 const config=read();if(!config?.url||!config.token)throw Error('Configure o Gemini em Perfil → IA online · Gemini.');
 if(!Array.isArray(result.candidates)||!result.candidates.length)throw Error('Não há candidatos verificados para enviar ao Gemini.');
 // The Worker already deployed in Cloudflare can be older than this app:
 // version 3 asks Gemini for "up to five" and allows returning fewer, and it
 // accepts at most 20 candidates per request. Sending 24 or trusting one
 // reply therefore produced only two Gemini picks in production. Keep each
 // request inside the deployed contract and, when the first reply is below
 // the six-pick floor, ask again only among the remaining candidates.
 // Gemini complements the CENA list, never repeats it: titles already
 // shown in "Sugestões do CENA" (result.items) are excluded from the pool,
 // and the six-pick floor is completed with new titles only.
 const shown=new Set((result.items||[]).map(x=>x.id));
 const pool=result.candidates.filter(x=>!shown.has(x.id)).slice(0,40),target=Math.min(6,pool.length),selected=[],chosen=new Set();
 const ask=async(batch,instruction)=>{
  const request=instruction+(query?` Pedido: ${String(query).slice(0,Math.max(0,200-instruction.length-9))}`:'');
  let response;
  try{response=await fetcher(origin(config.url)+'/api/ai/similar',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+config.token},signal:AbortSignal.timeout(35000),body:JSON.stringify({seed:compact(result.seed),candidates:batch.map(x=>({...compact(x),description:[x.recommendationReason||'',(x.similarEvidence||[]).map(proof=>proof.quote).join(' '),String(x.plot||x.description||'')].join(' ').slice(0,900)})),query:request.slice(0,200)})});}catch{throw Error('Não consegui alcançar o Worker. Confira a internet e o endereço.');}
  checkResponse(response);
  let data;try{data=await response.json();}catch{throw Error('O servidor não retornou uma resposta compatível com o CENA.');}
  if(!response.ok)throw Error(response.status===401?'Token recusado pelo Worker. Confira CENA_AI_ACCESS_TOKEN.':String(data.error||'Não consegui consultar o Gemini.').slice(0,500));
  const allowed=new Map(batch.map(x=>[x.id,x])),seen=new Set();
  if(!Array.isArray(data.items))throw Error('Resposta incompatível com os candidatos do catálogo.');
  // One malformed pick must not discard the whole reply: that silently
  // froze the shelf below the six-pick floor (photo 2026-12-22, 3 picks).
  // Keep only verified, unique IDs with a reason, truncated to contract.
  return data.items.filter(x=>x&&allowed.has(x.id)&&!seen.has(x.id)&&seen.add(x.id)&&typeof x.reason==='string'&&x.reason.trim()).slice(0,10).map(x=>({...allowed.get(x.id),recommendationReason:x.reason.trim().slice(0,500),similarEvidence:[]}));
 };
 // The six-pick floor is a promise, not a hope: a short, empty or failed
 // completion reply retries among the remaining candidates (rotating the
 // batch so the same head is not re-asked) instead of silently keeping a
 // partial shelf. Only a rate limit stops the loop early.
 let cursor=0,lastError=null;
 for(let attempt=0;attempt<6&&selected.length<target;attempt++){
  const remaining=pool.filter(x=>!chosen.has(x.id));
  if(!remaining.length)break;
  const start=remaining.length>20?cursor%remaining.length:0;
  const batch=[...remaining.slice(start),...remaining.slice(0,start)].slice(0,20);
  const needed=target-selected.length;
  const instruction=attempt===0
   ?`Retorne de ${target} a ${Math.min(10,pool.length)} opções ranqueadas, cada uma com motivo curto; só retorne menos se as demais forem claramente irrelevantes.`
   :`Complete a seleção anterior: escolha exatamente ${needed} ${needed===1?'opção':'opções'} destes candidatos restantes, ranqueadas e com motivo curto. Todos já passaram no filtro de enredo; não devolva menos.`;
  let rows;
  try{rows=await ask(batch,instruction);}
  catch(error){
   lastError=error;
   if(/Limite do Gemini/.test(error.message))break;
   cursor+=needed;continue;
  }
  if(!rows.length){cursor+=needed;continue;}
  for(const row of rows)if(!chosen.has(row.id)&&selected.length<10){chosen.add(row.id);selected.push(row);}
 }
 if(!selected.length&&lastError)throw lastError;
 return selected;
 },
 async identifyCover(image,lines=[],regions=[]){
  checkRate();
  const config=read();if(!config?.url||!config.token)throw Error('Conecte o Gemini em Perfil → IA online · Gemini.');
  if(typeof image!=='string'||!/^data:image\/jpeg;base64,\/9j\//.test(image)||image.length>1400040)throw Error('Selecione novamente uma capa para preparar a imagem.');
  let response;
  try{response=await fetcher(origin(config.url)+'/api/ai/identify-cover',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+config.token},signal:AbortSignal.timeout(40000),body:JSON.stringify({regions:Array.isArray(regions)?regions.slice(0,64).filter(x=>x&&typeof x.text==='string'&&[x.x,x.y,x.width,x.height].every(v=>Number.isFinite(v)&&v>=0&&v<=20000)).map(x=>({text:x.text.slice(0,160),x:x.x,y:x.y,width:x.width,height:x.height})):[],image:{mimeType:'image/jpeg',data:image.split(',')[1]},lines:lines.filter(x=>typeof x==='string').slice(0,24).map(x=>x.slice(0,150))})});}catch{throw Error('Não consegui analisar a capa online. Confira a conexão e tente novamente.');}
  checkResponse(response);
 let data;try{data=await response.json();}catch{throw Error('Resposta de reconhecimento incompatível.');}
  if(response.status===404)throw Error('O serviço de reconhecimento de imagens precisa ser atualizado na Cloudflare. A busca local continua disponível.');
  if(!response.ok)throw Error(response.status===401?'Token do CENA recusado. Confira a conexão Gemini no Perfil.':String(data.error||'Não consegui analisar a capa.').slice(0,500));
  if(!Array.isArray(data.titles)||data.titles.length>3||data.titles.some(x=>!x||typeof x.title!=='string'||!x.title.trim()||x.title.length>160))throw Error('O Gemini não retornou títulos válidos.');
  return {reading:parseCoverReading(data.reading),titles:data.titles.map(x=>({title:x.title.trim(),originalTitle:typeof x.originalTitle==='string'?x.originalTitle.slice(0,160):'',year:/^\d{4}$/.test(x.year||'')?x.year:'',type:['movie','series'].includes(x.type)?x.type:'unknown'})),visibleText:Array.isArray(data.visibleText)?data.visibleText.filter(x=>typeof x==='string').slice(0,12).map(x=>x.slice(0,150)):[],uncertain:data.uncertain!==false};
 },
 mount(target){
  const config=read();
  target.innerHTML='<h2>IA online · Gemini</h2><p>Funciona no CENA para Android com internet, sem instalar uma IA local.</p><p class="online-ai-status muted" role="status" aria-live="polite" tabindex="-1"></p><form><label>Endereço do Worker<input name="url" type="url" required></label><label>Token do CENA<input name="token" type="password" autocomplete="off" maxlength="512" placeholder="Cole o valor de CENA_AI_ACCESS_TOKEN"></label><p class="muted">Na Cloudflare, use o valor que você criou no secret CENA_AI_ACCESS_TOKEN. Não é sua senha nem a chave Gemini. Deixe vazio para manter um token já salvo.</p><button class="primary" type="submit">Salvar e testar Gemini</button></form><div class="actions"><button class="secondary" data-test>Testar Gemini</button><button class="secondary" data-remove>Remover conexão</button></div><p class="muted">O título, o pedido e até vinte candidatos do catálogo por consulta são enviados ao Worker e ao Gemini. Se vierem poucas escolhas, o CENA pede a complementação entre os candidatos restantes. A API possui limites próprios.</p>';
  const status=target.querySelector('[role=status]'),url=target.querySelector('[name=url]'),token=target.querySelector('[name=token]');
  url.value=config?.url||DEFAULT_URL;
  const report=(message,state='idle')=>{status.textContent=message;status.dataset.state=state;};
  report(api.configured()?'Conexão salva. Toque em Testar Gemini para conferir.':'Gemini ainda não conectado. Cole o token do CENA e toque em Salvar e testar.');
  const saveDraft=()=>{
   const next=origin(url.value),saved=read(),value=token.value.trim();
   if(!value&&(!saved?.token||saved.url!==next))throw Error('Cole o valor completo de CENA_AI_ACCESS_TOKEN para conectar o Gemini.');
   api.save(next,value||saved.token);token.value='';
  };
  const test=async()=>{
   try{saveDraft();}catch(error){report(error.message,'error');status.focus({preventScroll:true});status.scrollIntoView({block:'center'});return;}
   const buttons=[...target.querySelectorAll('button')];buttons.forEach(button=>button.disabled=true);
   report('Conexão salva. Testando o Gemini pelo Worker…','loading');
   try{
    await api.select({seed:{id:'tt0118571',type:'movie',name:'Air Force One',description:'O presidente dos Estados Unidos enfrenta terroristas em seu avião.'},candidates:[{id:'tt2334879',type:'movie',name:'White House Down',description:'Um policial tenta proteger o presidente dos Estados Unidos durante um ataque à Casa Branca.'}]},'Ação envolvendo o presidente dos Estados Unidos');
    report('Gemini respondeu. Conexão autenticada e pronta para recomendações. Não é necessário um modelo local.','ok');
   }catch(error){report(error.message,'error');}
   finally{buttons.forEach(button=>button.disabled=false);if(status.isConnected)status.scrollIntoView({block:'nearest'});}
  };
  target.querySelector('form').onsubmit=e=>{e.preventDefault();test();};
  target.querySelector('[data-test]').onclick=test;
  target.querySelector('[data-remove]').onclick=()=>{try{api.remove();api.mount(target);}catch(error){report(error.message,'error');}};
 }
 };return api;
}

import test from 'node:test';import assert from 'node:assert/strict';import {createOnlineAI} from '../web/online-ai.js';import {buildBackup} from '../web/backup.js';
const fixture={seed:{id:'tt0118571',type:'movie',name:'Air Force One'},candidates:[{id:'tt2334879',type:'movie',name:'White House Down',description:'presidente'}]};
function storage(){const data=new Map();return {getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};}
test('online AI sends a bounded request to the configured Worker and validates identities',async()=>{let request;const s=storage(),api=createOnlineAI(s,{fetcher:async(url,options)=>{request={url,options};return {ok:true,json:async()=>({items:[{id:'tt2334879',reason:'Enredo envolvendo o presidente.'}]})};}});api.save('https://cena-ia.terrestre.workers.dev','x'.repeat(32));const rows=await api.select(fixture,'ação');assert.equal(rows[0].name,'White House Down');assert.equal(request.url,'https://cena-ia.terrestre.workers.dev/api/ai/similar');assert.equal(request.options.headers.Authorization,'Bearer '+'x'.repeat(32));assert.ok(!request.options.body.includes('history'));assert.ok(!JSON.stringify(buildBackup(s)).includes('x'.repeat(32)));api.remove();assert.equal(api.configured(),false);});
test('online AI never admits invented IDs and reports authorization failures',async()=>{const invented=createOnlineAI(storage(),{fetcher:async()=>({ok:true,json:async()=>({items:[{id:'tt9999999',reason:'inventado'}]})})});invented.save('https://cena-ia.terrestre.workers.dev','x'.repeat(32));assert.deepEqual(await invented.select(fixture),[],'ID inventado entrou na seleção');const unauthorized=createOnlineAI(storage(),{fetcher:async()=>({ok:false,status:401,json:async()=>({error:'unauthorized'})})});unauthorized.save('https://cena-ia.terrestre.workers.dev','x'.repeat(32));await assert.rejects(unauthorized.select(fixture));});
test('online AI refuses insecure origins and missing setup before network access',async()=>{const api=createOnlineAI(storage(),{fetcher:()=>{assert.fail('must not fetch');}});assert.throws(()=>api.save('http://example.com','x'.repeat(32)));assert.throws(()=>api.save('https://user:pass@example.com','x'.repeat(32)));await assert.rejects(api.select(fixture),/Configure/);});
test('an existing Worker token is tested as supplied without a client-only minimum length',async()=>{const api=createOnlineAI(storage(),{fetcher:async()=>({ok:true,json:async()=>({items:[]})})});api.save('https://cena-ia.terrestre.workers.dev','fixture-9');assert.equal(api.configured(),true);assert.deepEqual(await api.select(fixture),[]);assert.throws(()=>api.save('https://cena-ia.terrestre.workers.dev','CENA_AI_ACCESS_TOKEN'),/não o nome/);});
test('camera sends only the selected JPEG and OCR to the authenticated Worker, never a catalog history',async()=>{
 let body;const api=createOnlineAI(storage(),{fetcher:async(url,options)=>{assert.ok(url.endsWith('/api/ai/identify-cover'));body=JSON.parse(options.body);return {ok:true,json:async()=>({titles:[{title:'Hiroshima: Out of the Ashes',year:'1990',type:'movie',id:'ignored'}],visibleText:[],uncertain:false})};}});api.save('https://cena-ia.terrestre.workers.dev','fixture-token');const result=await api.identifyCover('data:image/jpeg;base64,/9j/2Q==',['HROSHIN']);assert.equal(body.image.mimeType,'image/jpeg');assert.equal(body.image.data,'/9j/2Q==');assert.ok(!('history' in body));assert.equal(result.titles[0].id,undefined);
});
test('camera reports an older Worker clearly instead of treating a missing endpoint as a film match',async()=>{
 const api=createOnlineAI(storage(),{fetcher:async()=>({ok:false,status:404,json:async()=>({})})});api.save('https://cena-ia.terrestre.workers.dev','fixture-token');await assert.rejects(api.identifyCover('data:image/jpeg;base64,/9j/2Q=='),/Cloudflare/);
});

test('native Gemini settings migrate into the vault and observe Retry-After without resending',async()=>{
 const s=storage(), key='cena.online-ai.v1';
 s.setItem(key,JSON.stringify({url:'https://cena-ia.example',token:'test-cena-token'}));
 let sealed='{}', requests=0;
 const bridge={geminiConfig:()=>sealed,saveGeminiConfig:value=>{sealed=value;return true;}};
 const api=createOnlineAI(s,{bridge,fetcher:async()=>{requests++;return new Response('{}',{status:429,headers:{'Retry-After':'120'}});}});
 assert.equal(api.configured(),true);
 assert.equal(JSON.parse(sealed).token,'test-cena-token');
 assert.equal(s.getItem(key),'null');
 await assert.rejects(api.select(fixture),/2 min/);
 await assert.rejects(api.select(fixture),/2 min/);
 assert.equal(requests,1);
 api.remove();
 assert.equal(api.configured(),false);
});

test('a short Gemini reply is completed among the remaining candidates without exceeding the deployed Worker contract',async()=>{
 const candidates=Array.from({length:24},(_,i)=>({id:`tt${4000000+i}`,type:'movie',name:`Candidate ${i}`,description:'Aventuras espaciais.'}));
 const requests=[];
 const api=createOnlineAI(storage(),{fetcher:async(url,options)=>{
  const body=JSON.parse(options.body);requests.push(body);
  const count=requests.length===1?2:4;
  return {ok:true,json:async()=>({items:body.candidates.slice(0,count).map(x=>({id:x.id,reason:'Escolha do Gemini.'}))})};
 }});
 api.save('https://cena-ia.terrestre.workers.dev','fixture-token');
 const rows=await api.select({seed:{id:'tt0118571',type:'movie',name:'Seed'},candidates},'aventuras espaciais');
 assert.equal(rows.length,6);
 assert.equal(new Set(rows.map(x=>x.id)).size,6);
 assert.equal(requests.length,2);
 assert.equal(requests[0].candidates.length,20);
 assert.ok(requests[1].candidates.length<=20);
 assert.ok(!requests[1].candidates.some(x=>rows.slice(0,2).some(row=>row.id===x.id)));
 assert.match(requests[1].query,/exatamente 4 opções/);
 assert.match(requests[0].query,/^Retorne de 6 a 10/);
});

test('six Gemini picks need no completion request and a failed completion retries before keeping the honest partial selection',async()=>{
 const candidates=Array.from({length:12},(_,i)=>({id:`tt${4100000+i}`,type:'movie',name:`Candidate ${i}`,description:'Tema.'}));
 let calls=0;
 const complete=createOnlineAI(storage(),{fetcher:async(url,options)=>{calls++;const body=JSON.parse(options.body);return {ok:true,json:async()=>({items:body.candidates.slice(0,6).map(x=>({id:x.id,reason:'Motivo.'}))})};}});
 complete.save('https://cena-ia.terrestre.workers.dev','fixture-token');
 assert.equal((await complete.select({seed:{id:'tt0118571',type:'movie',name:'Seed'},candidates})).length,6);
 assert.equal(calls,1);

 calls=0;
 const partial=createOnlineAI(storage(),{fetcher:async(url,options)=>{
  calls++;const body=JSON.parse(options.body);
  if(calls>1)throw Error('offline');
  return {ok:true,json:async()=>({items:body.candidates.slice(0,2).map(x=>({id:x.id,reason:'Motivo.'}))})};
 }});
 partial.save('https://cena-ia.terrestre.workers.dev','fixture-token');
 assert.equal((await partial.select({seed:{id:'tt0118571',type:'movie',name:'Seed'},candidates})).length,2);
 assert.equal(calls,6);
});

test('Gemini never repeats titles already in the CENA list and completes the floor with new ones',async()=>{
 const candidates=Array.from({length:24},(_,i)=>({id:`tt${4200000+i}`,type:'movie',name:`Candidate ${i}`,description:'Aventuras espaciais.'}));
 const cenaItems=candidates.slice(0,10);
 const requests=[];
 const api=createOnlineAI(storage(),{fetcher:async(url,options)=>{
  const body=JSON.parse(options.body);requests.push(body);
  return {ok:true,json:async()=>({items:body.candidates.slice(0,6).map(x=>({id:x.id,reason:'Motivo próprio do Gemini.'}))})};
 }});
 api.save('https://cena-ia.terrestre.workers.dev','fixture-token');
 const rows=await api.select({seed:{id:'tt0118571',type:'movie',name:'Seed'},candidates,items:cenaItems},'aventuras espaciais');
 assert.equal(rows.length,6);
 assert.ok(rows.every(row=>!cenaItems.some(item=>item.id===row.id)),'título repetido entre CENA e Gemini');
 assert.ok(requests.every(body=>body.candidates.every(x=>!cenaItems.some(item=>item.id===x.id))));
});

test('a completion that fails or returns a malformed pick still completes six new titles',async()=>{
 const candidates=Array.from({length:40},(_,i)=>({id:`tt${4300000+i}`,type:'movie',name:`Candidate ${i}`,description:'Aventuras espaciais.'}));
 const cenaItems=candidates.slice(0,10);
 let calls=0;
 const api=createOnlineAI(storage(),{fetcher:async(url,options)=>{
  calls++;const body=JSON.parse(options.body);
  if(calls===2)throw Error('offline');
  if(calls===1)return {ok:true,json:async()=>({items:[...body.candidates.slice(0,3).map(x=>({id:x.id,reason:'Motivo.'})),{id:'tt9999999',reason:'inventado'},{id:body.candidates[3].id,reason:'x'.repeat(900)}]})};
  return {ok:true,json:async()=>({items:body.candidates.slice(0,2).map(x=>({id:x.id,reason:'Motivo.'}))})};
 }});
 api.save('https://cena-ia.terrestre.workers.dev','fixture-token');
 const rows=await api.select({seed:{id:'tt0118571',type:'movie',name:'Seed'},candidates,items:cenaItems},'aventuras espaciais');
 assert.ok(rows.length>=6,`piso de seis não cumprido: ${rows.length}`);
 assert.ok(rows.every(row=>!cenaItems.some(item=>item.id===row.id)),'título repetido entre CENA e Gemini');
 assert.ok(rows.every(row=>row.recommendationReason.length<=500));
});

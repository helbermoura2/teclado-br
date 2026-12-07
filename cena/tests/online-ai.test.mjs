import test from 'node:test';import assert from 'node:assert/strict';import {createOnlineAI} from '../web/online-ai.js';import {buildBackup} from '../web/backup.js';
const fixture={seed:{id:'tt0118571',type:'movie',name:'Air Force One'},candidates:[{id:'tt2334879',type:'movie',name:'White House Down',description:'presidente'}]};
function storage(){const data=new Map();return {getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)};}
test('online AI sends a bounded request to the configured Worker and validates identities',async()=>{let request;const s=storage(),api=createOnlineAI(s,{fetcher:async(url,options)=>{request={url,options};return {ok:true,json:async()=>({items:[{id:'tt2334879',reason:'Enredo envolvendo o presidente.'}]})};}});api.save('https://cena-ia.terrestre.workers.dev','x'.repeat(32));const rows=await api.select(fixture,'ação');assert.equal(rows[0].name,'White House Down');assert.equal(request.url,'https://cena-ia.terrestre.workers.dev/api/ai/similar');assert.equal(request.options.headers.Authorization,'Bearer '+'x'.repeat(32));assert.ok(!request.options.body.includes('history'));assert.ok(!JSON.stringify(buildBackup(s)).includes('x'.repeat(32)));api.remove();assert.equal(api.configured(),false);});
test('online AI rejects invented IDs and reports authorization failures',async()=>{for(const response of [{ok:true,json:async()=>({items:[{id:'tt9999999',reason:'inventado'}]})},{ok:false,status:401,json:async()=>({error:'unauthorized'})}]){const api=createOnlineAI(storage(),{fetcher:async()=>response});api.save('https://cena-ia.terrestre.workers.dev','x'.repeat(32));await assert.rejects(api.select(fixture));}});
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

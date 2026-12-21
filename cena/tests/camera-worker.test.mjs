import {test} from 'node:test';import assert from 'node:assert/strict';import {createWorker} from '../cloudflare/worker.mjs';
const env={CENA_AI_ACCESS_TOKEN:'fixture-token',GEMINI_API_KEY:'fake-provider-key',GEMINI_MODEL:'gemini-3.5-flash-lite'};
const request=(path,body,auth=true)=>new Request('https://cena.invalid'+path,{method:'POST',headers:{Origin:'https://appassets.androidplatform.net','Content-Type':'application/json',...(auth?{Authorization:'Bearer '+env.CENA_AI_ACCESS_TOKEN}:{})},body:JSON.stringify(body)});
const vision={image:{mimeType:'image/jpeg',data:'/9j/2Q=='},lines:['HROSHIN 0 UT OF THE A SHES']};
test('camera Worker sends a bounded JPEG to Gemini and returns title hints without fabricated IMDb IDs',async()=>{
 let upstream;const worker=createWorker(async(url,options)=>{upstream={url,options};return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({titles:[{title:'Hiroshima: Out of the Ashes',year:'1990',type:'movie',id:'tt-invented'}],visibleText:['HIROSHIMA','OUT OF THE ASHES'],uncertain:false})}]}}]});});
 const response=await worker.fetch(request('/api/ai/identify-cover',vision),env);assert.equal(response.status,200);const result=await response.json();assert.equal(result.titles[0].title,'Hiroshima: Out of the Ashes');assert.equal(result.titles[0].id,undefined);assert.ok(!JSON.stringify(result).includes(env.GEMINI_API_KEY));assert.ok(JSON.parse(upstream.options.body).contents[0].parts.some(x=>x.inlineData?.mimeType==='image/jpeg'));assert.ok(!upstream.options.body.includes('history'));
});
test('camera Worker refuses unauthenticated, non-JPEG and oversized requests before calling Gemini',async()=>{
 let calls=0;const worker=createWorker(async()=>{calls++;throw Error('must not call')});
 assert.equal((await worker.fetch(request('/api/ai/identify-cover',vision,false),env)).status,401);
 assert.equal((await worker.fetch(request('/api/ai/identify-cover',{image:{mimeType:'image/png',data:'bad'}}),env)).status,400);
 assert.equal((await worker.fetch(request('/api/ai/identify-cover',{image:{mimeType:'image/jpeg',data:'/9j/'+'A'.repeat(1500001)}}),env)).status,413);
 assert.equal(calls,0);
});
test('updated Worker preserves the existing recommendation endpoint and rejects invented candidate IDs',async()=>{
 let returned='tt2334879';const worker=createWorker(async()=>Response.json({candidates:[{content:{parts:[{text:JSON.stringify({items:[{id:returned,reason:'Mesmo tema.'}]})}]}}]}));
 const body={seed:{id:'tt0118571',type:'movie',name:'Air Force One'},candidates:[{id:'tt2334879',type:'movie',name:'White House Down'}]};
 assert.equal((await worker.fetch(request('/api/ai/similar',body),env)).status,200);returned='tt9999999';assert.equal((await worker.fetch(request('/api/ai/similar',body),env)).status,502);
});

test('semantic Worker preserves role-separated transcription and OCR coordinates without exposing secrets',async()=>{
 let body;const reading={title:'1917',subtitle:'',cast:['George MacKay'],awards:['3 NOMEAÇÕES GLOBOS DE OURO'],taglines:['O TEMPO É O INIMIGO'],other:['23 JANEIRO NOS CINEMAS']};
 const worker=createWorker(async(url,options)=>{body=JSON.parse(options.body);return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({reading,titles:[{title:'1917',year:'2019',type:'movie'}],visibleText:['1917'],uncertain:false})}]}}]});});
 const response=await worker.fetch(request('/api/ai/identify-cover',{...vision,regions:[{text:'1917',x:50,y:200,width:500,height:300}]}),env);const value=await response.json();assert.deepEqual(value.reading,reading);assert.ok(body.systemInstruction.parts[0].text.includes('PRIMEIRO'));assert.ok(body.contents[0].parts[0].text.includes('"height":300'));assert.ok(!JSON.stringify(value).includes(env.GEMINI_API_KEY));
});

test('Gemini 429 passes Retry-After to the Android WebView without a model retry', async()=>{
 let calls=0;
 const worker=createWorker(async()=>{calls++;return new Response(null,{status:429,headers:{'Retry-After':'91'}});});
 const response=await worker.fetch(new Request('https://cena.example/api/ai/similar',{
   method:'POST',headers:{Origin:'https://appassets.androidplatform.net',Authorization:'Bearer fixture-token','Content-Type':'application/json'},
   body:JSON.stringify({
     seed:{id:'tt0118571',type:'movie',name:'Air Force One'},
     candidates:[{id:'tt2334879',type:'movie',name:'White House Down'}]
   })
 }),{CENA_AI_ACCESS_TOKEN:'fixture-token',GEMINI_API_KEY:'test-key'});
 assert.equal(response.status,429);
 assert.equal(response.headers.get('Retry-After'),'91');
 assert.equal(response.headers.get('Access-Control-Expose-Headers'),'Retry-After');
 assert.equal(calls,1);
});

test('similar Worker accepts the full 24-candidate pool and reports version 5',async()=>{
 let upstream;
 const worker=createWorker(async(url,options)=>{upstream=JSON.parse(options.body);return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({items:Array.from({length:6},(_,i)=>({id:`tt${4200000+i}`,reason:'Mesmo tema.'}))})}]}}]});});
 const candidates=Array.from({length:24},(_,i)=>({id:`tt${4200000+i}`,type:'movie',name:`Candidate ${i}`,description:'Aventuras espaciais.'}));
 const response=await worker.fetch(request('/api/ai/similar',{seed:{id:'tt0118571',type:'movie',name:'Seed'},candidates,query:'aventuras espaciais'}),env);
 assert.equal(response.status,200);
 assert.equal((await response.json()).items.length,6);
 assert.match(upstream.systemInstruction.parts[0].text,/seis a dez/);
 const health=await worker.fetch(new Request('https://cena.invalid/'),env);
 assert.equal((await health.json()).version,5);
});

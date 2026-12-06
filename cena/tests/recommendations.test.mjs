import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rankRecommendations,RecommendationEngine} from '../web/recommendations.js';
import {seriesSummary} from '../web/series-view.js';
const watched={id:'tt0000001',type:'movie',name:'Meu filme policial',genres:['Crime','Drama'],cast:['Actor One'],status:'watched'};
const candidates=[{id:'tt0000002',type:'movie',name:'Crime novo',genres:['Crime','Drama'],cast:['Actor One']},{id:'tt0000003',type:'series',name:'Comédia nova',genres:['Comedy']},{...watched},{id:'tt0000002',type:'movie',name:'Duplicate',genres:['Crime']}];
test('content recommendations use watched genres and cast, exclude all saved titles, and deduplicate',()=>{
 const rows=rankRecommendations([watched],candidates);assert.equal(rows.length,2);assert.equal(rows[0].id,'tt0000002');assert.match(rows[0].recommendationReason,/comum.*Meu filme/);assert.ok(!rows.some(row=>row.id===watched.id));
});
test('a low personal rating is not interpreted as liking a watched film; IMDb ratings do not become personal preferences',()=>{
 const negative=rankRecommendations([watched],candidates,{notes:{'movie:tt0000001':{rating:'1'}}});assert.equal(negative[0].id,'tt0000003');
 const normal=rankRecommendations([{...watched,rating:'1'}],candidates);assert.equal(normal[0].id,'tt0000002');
});
test('empty tastes provide honest catalog discoveries and dismissals remain excluded',()=>{
 const rows=rankRecommendations([],candidates,{dismissed:['movie:tt0000002']});assert.ok(rows.every(row=>row.id!=='tt0000002'));assert.match(rows[0].recommendationReason,/descoberta/);
});
test('recommendation catalog is cached for twelve hours and an outage reuses the saved feed',async()=>{
 const values=new Map();let calls=0,offline=false,time=1700000000000;
 const engine=new RecommendationEngine({storage:{getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)},now:()=>time,details:async item=>item,fetcher:async url=>{calls++;if(offline)throw Error('offline');return{ok:true,json:async()=>({metas:candidates.filter(row=>url.includes('/'+row.type+'/'))})};}});
 const first=await engine.recommend([watched]);assert.ok(first.items.length);const after=calls;await engine.recommend([watched]);assert.equal(calls,after);
 offline=true;time+=13*3600000;const cached=await engine.recommend([watched]);assert.equal(cached.stale,true);assert.ok(cached.items.length);
});
test('series distinguish available episodes, future airings, unknown data and caught-up status',()=>{
 const now=Date.parse('2026-11-02T00:00:00Z');
 assert.equal(seriesSummary(null,now).state,'unknown');
 const available=seriesSummary({checkedAt:1,available:3,newEpisodes:1,next:{season:2,number:5,title:'Next'}},now);assert.equal(available.state,'new');assert.match(available.detail,/T2 · E5/);
 const future=seriesSummary({checkedAt:1,available:0,aired:10,next:{season:2,number:1,firstAired:'2026-12-01T00:00:00Z'}},now);assert.equal(future.state,'upcoming');assert.equal(future.headline,'Em dia');
 assert.equal(seriesSummary({checkedAt:1,available:0,aired:10,next:{}},now).state,'caught-up');
 assert.equal(seriesSummary({checkedAt:1,available:0,aired:0,next:{}},now).state,'unknown');
 assert.equal(seriesSummary({checkedAt:1,available:2,error:'offline',next:{}},now).state,'stale');
});

test('manual refresh fetches another page and excludes currently displayed identities',async()=>{
 const values=new Map(),urls=[];const engine=new RecommendationEngine({storage:{getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)},details:async x=>x,fetcher:async url=>{urls.push(url);return {ok:true,json:async()=>({metas:url.includes('skip=100')?[{id:'tt0000009',type:'movie',name:'Outra opção',genres:['Crime']}]:candidates.filter(x=>url.includes('/'+x.type+'/'))})};}});
 const first=await engine.recommend([watched]);const next=await engine.recommend([watched],{force:true,exclude:first.items.map(x=>x.type+':'+x.id)});assert.ok(urls.some(x=>x.includes('skip=100')));assert.ok(next.items.some(x=>x.id==='tt0000009'));assert.ok(next.items.every(x=>!first.items.some(y=>x.id===y.id&&x.type===y.type)));await engine.recommend([watched],{force:true});assert.ok(urls.some(x=>x.includes('skip=200')));
});
test('offline and exhausted catalogs never pretend the same titles are new suggestions',async()=>{
 const values=new Map();let offline=false;const engine=new RecommendationEngine({storage:{getItem:k=>values.get(k),setItem:(k,v)=>values.set(k,v)},details:async x=>x,fetcher:async()=>{if(offline)throw Error('offline');return {ok:true,json:async()=>({metas:[candidates[0]]})};}});
 const first=await engine.recommend([watched]);offline=true;const next=await engine.recommend([watched],{force:true,exclude:first.items.map(x=>x.type+':'+x.id)});assert.equal(next.stale,true);assert.deepEqual(next.items,[]);assert.ok(JSON.parse(values.get('cena.discovery.catalog.v1')).items.length);
});
test('manual refresh waits for an automatic request instead of returning its unchanged result',async()=>{
 let release;const wait=new Promise(r=>release=r);let calls=0;const engine=new RecommendationEngine({details:async()=>{await wait;return watched;},fetcher:async url=>{calls++;return {ok:true,json:async()=>({metas:[url.includes('skip=100')?{id:'tt0000009',type:'movie',name:'Outra opção'}:candidates[0]]})};}});
 const first=engine.recommend([watched]),next=engine.recommend([watched],{force:true,exclude:['movie:tt0000002']});release();await first;const result=await next;assert.ok(result.items.every(x=>x.id!=='tt0000002'));assert.ok(result.items.some(x=>x.id==='tt0000009'));assert.ok(calls>=4);
});

test('topRated orders the catalog by IMDb rating, keeps ties in catalog order and ranks contiguously',async()=>{
 const rated=(id,rating)=>({id,type:'movie',name:'Filme '+id,genres:['Drama'],imdbRating:rating});
 const metas=[rated('tt0100001','9.3'),rated('tt0100002',null),rated('tt0100003','8.1'),rated('tt0100004','9.3'),...Array.from({length:96},(_,index)=>rated('tt0100'+String(100+index).padStart(3,'0'),'5.0'))];
 const values=new Map();
 const engine=new RecommendationEngine({storage:{getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)},details:async item=>item,fetcher:async url=>({ok:true,json:async()=>({metas:metas.filter(row=>url.includes('/'+row.type+'/'))})})});
 const result=await engine.topRated('movie');
 assert.equal(result.items.length,100);
 assert.equal(result.items[0].id,'tt0100001');
 assert.equal(result.items[1].id,'tt0100004');
 assert.equal(result.items[2].id,'tt0100003');
 assert.equal(result.items.at(-1).id,'tt0100002');
 assert.ok(result.items.every((row,index)=>row.topRank===index+1));
 assert.equal(result.source,'Cinemeta');
});
test('topRated keeps only the first one hundred titles',async()=>{
 const metas=[{id:'tt0200001',type:'movie',name:'O melhor',genres:['Drama'],imdbRating:'9.9'},...Array.from({length:105},(_,index)=>({id:'tt0200'+String(100+index).padStart(3,'0'),type:'movie',name:'Filme '+(100+index),genres:['Drama'],imdbRating:'5.0'}))];
 const values=new Map();
 const engine=new RecommendationEngine({storage:{getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)},details:async item=>item,fetcher:async url=>({ok:true,json:async()=>({metas:metas.filter(row=>url.includes('/'+row.type+'/'))})})});
 const result=await engine.topRated('movie');
 assert.equal(result.items.length,100);
 assert.equal(result.items[0].id,'tt0200001');
 assert.equal(result.items[99].topRank,100);
});
test('topRated excludes dismissed, disliked and saved titles and rejects an unknown type',async()=>{
 const metas=Array.from({length:6},(_,index)=>({id:'tt030000'+(index+1),type:'movie',name:'Filme '+(index+1),genres:['Drama'],imdbRating:String(9-index)}));
 const values=new Map([['cena.discovery.dismissed.v1',JSON.stringify(['movie:tt0300002'])],['cena.feedback.v1',JSON.stringify({'movie:tt0300003':{value:'dislike'}})]]);
 const engine=new RecommendationEngine({storage:{getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)},details:async item=>item,fetcher:async url=>({ok:true,json:async()=>({metas:metas.filter(row=>url.includes('/'+row.type+'/'))})})});
 const result=await engine.topRated('movie',{exclude:['movie:tt0300004']});
 assert.deepEqual(result.items.map(row=>row.id),['tt0300001','tt0300005','tt0300006']);
 assert.deepEqual(result.items.map(row=>row.topRank),[1,2,3]);
 await assert.rejects(engine.topRated('book'),/Tipo inválido/);
});

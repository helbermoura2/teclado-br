import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rankRecommendations,RecommendationEngine,imdbQualityBonus} from '../web/recommendations.js';
import {applyCardFeedback,setFeedback,readFeedback,recordSuggestionOutcome,removeSuggestionOutcome,readSuggestionOutcomes} from '../web/feedback.js';
import {buildTasteProfile,recencyWeight,readTasteAdjustments,setTasteAdjustment,TASTE_PROFILE_KEY} from '../web/taste-features.js';

const storageOf=(initial={})=>{const values=new Map(Object.entries(initial));
 return {values,getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};};
const movie=(id,name,extra={})=>({id,type:'movie',name,...extra});
const NOW=Date.parse('2026-12-20T12:00:00Z');
const daysAgo=days=>new Date(NOW-days*86400000).toISOString();

// 1. Gostei fora da biblioteca não se recomenda a si mesmo.
test('like/dislike/seen feedback excludes candidates but liked title still seeds taste',()=>{
 const liked=movie('tt1000001','Interstellar',{genres:['Sci-Fi'],cast:['Matthew McConaughey']});
 const feedback={'movie:tt1000001':{value:'like',at:NOW,item:liked},
  'movie:tt1000002':{value:'dislike',at:NOW,item:movie('tt1000002','Rejeitado')},
  'movie:tt1000003':{value:'seen',at:NOW,item:movie('tt1000003','Já visto')}};
 const candidates=[liked,movie('tt1000002','Rejeitado',{genres:['Sci-Fi']}),
  movie('tt1000003','Já visto',{genres:['Sci-Fi']}),
  movie('tt1000004','Ficção nova',{genres:['Sci-Fi'],cast:['Matthew McConaughey']})];
 const rows=rankRecommendations([],candidates,{feedback,now:NOW});
 assert.deepEqual(rows.map(row=>row.id),['tt1000004']);
 assert.match(rows[0].recommendationReason,/Interstellar/);
});

test('engine excludes liked titles from recommendations and topRated',async()=>{
 const liked=movie('tt1100001','Amado',{genres:['Drama'],imdbRating:'9.9'});
 const metas=[liked,movie('tt1100002','Drama novo',{genres:['Drama'],imdbRating:'8.0'})];
 const storage=storageOf({'cena.feedback.v1':JSON.stringify({'movie:tt1100001':{value:'like',at:NOW,item:liked}})});
 const engine=new RecommendationEngine({storage,now:()=>NOW,details:async item=>item,
  fetcher:async url=>({ok:true,json:async()=>({metas:url.includes('/movie/')?metas:[]})})});
 const recommended=await engine.recommend([]);
 assert.ok(!recommended.items.some(row=>row.id==='tt1100001'));
 const top=await engine.topRated('movie');
 assert.deepEqual(top.items.map(row=>row.id),['tt1100002']);
});

// 2. Explicação multi-sinal fiel: cita só o que pesou.
test('reason cites genre plus shared actor from the seed that actually matched',()=>{
 const seed=movie('tt1200001','Interstellar',{genres:['Sci-Fi'],cast:['Matthew McConaughey'],status:'watched',watchedAt:daysAgo(2)});
 const candidate=movie('tt1200002','Outra ficção',{genres:['Sci-Fi'],cast:['Matthew McConaughey'],directors:['Outra Pessoa']});
 const [row]=rankRecommendations([seed],[candidate],{now:NOW});
 assert.match(row.recommendationReason,/Ficção científica \+ ator em comum \(Matthew McConaughey\) — como em Interstellar\./);
 assert.ok(!/direção/.test(row.recommendationReason));
 assert.deepEqual(row.recommendationSignals.map(signal=>signal.kind).sort(),['actor','genre']);
});

test('reason never attributes a director match to a theme (or vice versa)',()=>{
 const seed=movie('tt1200011','Filme do diretor',{genres:['Drama'],directors:['Diretora X'],
  description:'A quiet family portrait.',status:'watched',watchedAt:daysAgo(1)});
 const byDirector=movie('tt1200012','Outro da diretora',{genres:['Comedy'],directors:['Diretora X'],description:'A loud party.'});
 const [row]=rankRecommendations([seed],[byDirector],{now:NOW});
 assert.match(row.recommendationReason,/direção de Diretora X — como em Filme do diretor/i);
 assert.ok(!/tema/.test(row.recommendationReason));
 const samuraiSeed=movie('tt1200013','Samurai antigo',{genres:['Action'],description:'A ronin wanders.',status:'watched',watchedAt:daysAgo(1)});
 const samurai=movie('tt1200014','Samurai novo',{genres:['Drama'],description:'A samurai returns home.'});
 const [themed]=rankRecommendations([samuraiSeed],[samurai],{now:NOW});
 assert.match(themed.recommendationReason,/tema de samurais — como em Samurai antigo/i);
 assert.ok(!/direção|ator/.test(themed.recommendationReason));
});

// 3a. Ator favorito: elenco repetido nos assistidos/gostei pesa e é citado.
test('repeated cast becomes a favorite actor feature with its own explanation',()=>{
 const seeds=[movie('tt1300001','Primeiro dela',{genres:['Drama'],cast:['Atriz Repetida'],status:'watched',watchedAt:daysAgo(3)}),
  movie('tt1300002','Segundo dela',{genres:['Comedy'],cast:['Atriz Repetida'],status:'watched',watchedAt:daysAgo(5)})];
 const withFavorite=movie('tt1300003','Com a favorita',{genres:['Horror'],cast:['Atriz Repetida']});
 const without=movie('tt1300004','Sem ela',{genres:['Horror'],cast:['Outra Atriz']});
 const rows=rankRecommendations(seeds,[without,withFavorite],{now:NOW});
 assert.equal(rows[0].id,'tt1300003');
 assert.match(rows[0].recommendationReason,/seu ator favorito Atriz Repetida/i);
 assert.ok(rows[0].recommendationSignals.some(signal=>signal.kind==='favorite-actor'));
 assert.ok(!rows[1].recommendationSignals.some(signal=>signal.kind==='favorite-actor'));
});

// 3b. Recência: semente recente pesa mais que a antiga, com decaimento.
test('recency decays seed weight and recent taste wins the ranking',()=>{
 assert.equal(recencyWeight(NOW,NOW),1);
 assert.ok(recencyWeight(daysAgo(180),NOW)<.7&&recencyWeight(daysAgo(180),NOW)>.6);
 assert.ok(recencyWeight(daysAgo(3650),NOW)>=.35);
 assert.equal(recencyWeight('',NOW),.7);
 const recent=movie('tt1400001','Policial recente',{genres:['Crime'],status:'watched',watchedAt:daysAgo(1)});
 const old=movie('tt1400002','Comédia antiga',{genres:['Comedy'],status:'watched',watchedAt:daysAgo(1500)});
 const rows=rankRecommendations([old,recent],
  [movie('tt1400003','Comédia nova',{genres:['Comedy']}),movie('tt1400004','Policial novo',{genres:['Crime']})],{now:NOW});
 assert.equal(rows[0].id,'tt1400004');
});

// 3c. Qualidade: desempate pequeno, limitado, sem nota não pesa.
test('IMDb quality is a small bounded tiebreak and low ratings are capped',()=>{
 assert.equal(imdbQualityBonus('10'),.03);
 assert.equal(imdbQualityBonus('7'),0);
 assert.equal(imdbQualityBonus('2'),-.03);
 assert.equal(imdbQualityBonus(null),0);
 assert.equal(imdbQualityBonus('lixo'),0);
 const seed=movie('tt1500001','Drama visto',{genres:['Drama'],status:'watched',watchedAt:daysAgo(1)});
 const rows=rankRecommendations([seed],
  [movie('tt1500002','Drama fraco',{genres:['Drama'],imdbRating:'4.0'}),
   movie('tt1500003','Drama forte',{genres:['Drama'],imdbRating:'9.0'})],{now:NOW});
 assert.equal(rows[0].id,'tt1500003');
 assert.ok(Math.abs(rows[0].affinity-rows[1].affinity)<=.06);
});

test('low personal rating penalty is normalized across many negative seeds',()=>{
 const negatives=Array.from({length:8},(_,index)=>movie('tt160000'+index,'Ruim '+index,{genres:['Crime'],status:'watched',watchedAt:daysAgo(1)}));
 const notes=Object.fromEntries(negatives.map(item=>[`movie:${item.id}`,{rating:'1'}]));
 const [row]=rankRecommendations(negatives,[movie('tt1600010','Policial parecido',{genres:['Crime']})],{notes,now:NOW});
 assert.ok(row.affinity>=-.6,`affinity ${row.affinity} abaixo do teto da penalidade`);
});

// 4. Perfil de gosto visível/editável, persistido e respeitado no ranking.
test('taste profile derives favorite genres/actors with weights from existing data',()=>{
 const items=[movie('tt1700001','Ficção um',{genres:['Sci-Fi'],cast:['Ator A'],status:'watched',watchedAt:daysAgo(1)}),
  movie('tt1700002','Ficção dois',{genres:['Sci-Fi'],cast:['Ator A'],status:'watched',watchedAt:daysAgo(2)}),
  movie('tt1700003','Quero ver',{genres:['Horror'],cast:['Ator B'],status:'watchlist',addedAt:daysAgo(1)})];
 const feedback={'movie:tt1700004':{value:'like',at:NOW,item:movie('tt1700004','Amado',{genres:['Sci-Fi'],cast:['Ator A']})},
  'movie:tt1700005':{value:'dislike',at:NOW,item:movie('tt1700005','Odiado',{genres:['Horror'],cast:['Ator B']})}};
 const profile=buildTasteProfile({items,feedback,now:NOW});
 assert.equal(profile.genres[0].name,'Sci-Fi');
 assert.equal(profile.genres[0].titles,3);
 assert.equal(profile.actors[0].name,'Ator A');
 assert.equal(profile.actors[0].titles,3);
 assert.ok(!profile.genres.some(row=>row.name==='Horror'&&row.weight>0));
});

test('manual boost/veto persists locally and the ranking respects it',()=>{
 const storage=storageOf();
 setTasteAdjustment(storage,'genre','Horror','veto');
 setTasteAdjustment(storage,'actor','Ator Destacado','boost');
 assert.ok(storage.values.has(TASTE_PROFILE_KEY));
 const adjustments=readTasteAdjustments(storage);
 const seed=movie('tt1800001','Terror visto',{genres:['Horror','Drama'],status:'watched',watchedAt:daysAgo(1)});
 const rows=rankRecommendations([seed],
  [movie('tt1800002','Terror novo',{genres:['Horror']}),
   movie('tt1800003','Drama com destacado',{genres:['Drama'],cast:['Ator Destacado']}),
   movie('tt1800004','Drama comum',{genres:['Drama'],cast:['Ator Comum']})],
  {now:NOW,tasteAdjustments:adjustments});
 assert.ok(!rows.some(row=>row.id==='tt1800002'),'gênero vetado não pode ser recomendado');
 assert.equal(rows[0].id,'tt1800003');
 assert.match(rows[0].recommendationReason,/ator que você destacou \(Ator Destacado\)/i);
 const profile=buildTasteProfile({items:[seed],now:NOW,adjustments});
 const horror=profile.genres.find(row=>row.name==='Horror');
 assert.equal(horror.adjustment,'veto');
 assert.equal(horror.effectiveWeight,0);
 assert.ok(profile.actors.some(row=>row.name==='Ator Destacado'&&row.adjustment==='boost'));
 setTasteAdjustment(storage,'genre','Horror',null);
 assert.equal(readTasteAdjustments(storage).genres.horror,undefined);
});

// 5. Origem sugestão→quero/assistido: contador só no aparelho.
test('suggestion outcomes count want/watched once per title, locally',()=>{
 const storage=storageOf();
 const item=movie('tt1900001','Sugerido');
 assert.equal(recordSuggestionOutcome(storage,item,'want',{now:NOW}).recorded,true);
 assert.equal(recordSuggestionOutcome(storage,item,'watchlist',{now:NOW+1000}).recorded,false);
 recordSuggestionOutcome(storage,item,'seen',{now:NOW+2000});
 recordSuggestionOutcome(storage,movie('tt1900002','Outro'),'dislike',{now:NOW});
 assert.deepEqual(readSuggestionOutcomes(storage).counts,{want:1,watched:1,dislike:1});
 assert.equal(removeSuggestionOutcome(storage,item,'want'),true);
 assert.deepEqual(readSuggestionOutcomes(storage).counts,{want:0,watched:1,dislike:1});
 assert.throws(()=>recordSuggestionOutcome(storage,item,'comprou'),/Desfecho inválido/);
});

// 6. Feedback no cartão com desfazer exato.
test('applyCardFeedback undo restores the exact previous state',()=>{
 const storage=storageOf();
 const item=movie('tt2000001','Cartão',{genres:['Drama'],cast:['Ator A']});
 const first=applyCardFeedback(storage,item,'dislike',{now:NOW});
 assert.equal(readFeedback(storage)['movie:tt2000001'].value,'dislike');
 assert.equal(first.undo(),true);
 assert.deepEqual(readFeedback(storage),{});
 assert.equal(first.undo(),false);
 setFeedback(storage,item,'like',NOW-5000);
 const before=JSON.parse(storage.values.get('cena.feedback.v1'));
 const second=applyCardFeedback(storage,item,'seen',{now:NOW});
 assert.equal(readFeedback(storage)['movie:tt2000001'].value,'seen');
 second.undo();
 assert.deepEqual(JSON.parse(storage.values.get('cena.feedback.v1')),before);
 assert.throws(()=>applyCardFeedback(storage,item,'talvez'),/Preferência inválida/);
});

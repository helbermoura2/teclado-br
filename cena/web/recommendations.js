import {titleThemes,themeLabel,titleGenres as genres,recencyWeight,buildTasteProfile,readTasteAdjustments,normalizeTasteAdjustments} from './taste-features.js';
import {getTitleDetails} from './search-public.js';
import {trustedArtwork} from './artwork.js';
import {storyOpinion} from './story-layout.js';
const normalize=value=>String(value||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
const key=item=>`${item.type}:${item.id}`;
const valid=item=>/^tt\d{5,12}$/.test(item?.id||'')&&['movie','series'].includes(item.type);
const genreNames={action:'Ação',adventure:'Aventura',animation:'Animação',comedy:'Comédia',crime:'Policial',documentary:'Documentário',drama:'Drama',family:'Família',fantasy:'Fantasia',horror:'Terror',mystery:'Mistério',romance:'Romance','sci-fi':'Ficção científica','science fiction':'Ficção científica',thriller:'Suspense',war:'Guerra',western:'Faroeste',history:'História',biography:'Biografia'};
export const genreLabel=value=>genreNames[normalize(value)]||value;
const stops=new Set('the and for with from this that their they have about into after before uma para com dos das que por pelo pela como mais seus suas filme film movie series television story'.split(' '));
function features(item){
 const vector=new Map();const add=(token,weight)=>vector.set(token,(vector.get(token)||0)+weight);
 for(const genre of genres(item))add('g:'+normalize(genre),3);
 for(const theme of titleThemes(item))add('t:'+theme,4);
 for(const name of item.directors||[])add('d:'+normalize(name),2);
 for(const name of (item.cast||[]).slice(0,5))add('a:'+normalize(name),1.2);
 for(const word of normalize(item.description||'').match(/[a-z]{3,}/g)||[])if(!stops.has(word))add('w:'+word,.1);
 return vector;
}
function weightedVectors(documents){
 const raw=documents.map(features),frequency=new Map();
 for(const vector of raw)for(const token of vector.keys())frequency.set(token,(frequency.get(token)||0)+1);
 return raw.map(vector=>{let norm=0;for(const [token,weight]of vector){const value=weight*(1+Math.log((documents.length+1)/((frequency.get(token)||0)+1)));vector.set(token,value);norm+=value*value;}norm=Math.sqrt(norm)||1;for(const [token,value]of vector)vector.set(token,value/norm);return vector;});
}
const similarity=(a,b)=>{let value=0;for(const [token,weight]of a)value+=weight*(b.get(token)||0);return value;};
function preference(item,notes){const note=notes?.[key(item)]||{};return storyOpinion(note.caption||'',note.rating||'').score;}
// Qualidade como desempate pequeno e limitado: nota IMDb 7 é neutra, 10 soma
// no máximo +0,03 de afinidade e 4 (ou menos) subtrai no máximo −0,03.
// Sem nota conhecida, não pesa nada — nunca vira preferência pessoal.
export function imdbQualityBonus(rating){
 const value=Number(String(rating??'').replace(',','.'));
 if(!Number.isFinite(value)||value<=0||value>10)return 0;
 return Math.max(-.03,Math.min(.03,(value-7)/3*.03));
}
export function selectTasteSeeds(items,notes={}){
 return items.filter(valid).map(item=>({item,rating:preference(item,notes),seen:item.status==='watched'||item.watchedEpisodes>0}))
  .sort((a,b)=>Number(b.seen)-Number(a.seen)||(b.rating??5)-(a.rating??5)||String(b.item.watchedAt||b.item.addedAt||'').localeCompare(String(a.item.watchedAt||a.item.addedAt||'')))
  .slice(0,12).map(row=>row.item);
}
// Atores favoritos: elenco repetido em títulos assistidos/gostei (≥2 títulos
// positivos). Vem do perfil de gosto quando fornecido e das sementes ricas
// (com elenco) sempre; um título só é "ator em comum", não favorito.
function favoriteActors(profile,seedData){
 const favorites=new Map();
 const offer=(name,titles,example)=>{const id=normalize(name);if(!id||titles<2)return;const row=favorites.get(id)||{name,titles:0,example:null};row.titles=Math.max(row.titles,titles);if(example&&!row.example)row.example=example;favorites.set(id,row);};
 for(const row of profile?.actors||[])offer(row.name,row.titles||0,null);
 const counts=new Map();
 for(const seed of seedData){if(seed.negative)continue;for(const name of new Set((seed.item.cast||[]).slice(0,5).map(normalize)))counts.set(name,(counts.get(name)||0)+1);}
 for(const seed of seedData){if(seed.negative)continue;for(const name of (seed.item.cast||[]).slice(0,5))offer(name,counts.get(normalize(name))||0,seed.item.name);}
 return favorites;
}
export function rankRecommendations(items,candidates,{notes={},seeds=null,limit=24,dismissed=[],now=Date.now(),feedback={},tasteAdjustments=null,profile=null}={}){
 // Sem sementes explícitas, o gosto nasce da biblioteca + feedback: gostei
 // vira semente forte e não combina, semente negativa — nunca candidatos.
 if(!seeds){
  const merged=new Map(items.map(item=>[key(item),item])),effectiveNotes={...notes};
  for(const row of Object.values(feedback||{})){
   if(!row?.item||!valid(row.item)||!['like','dislike'].includes(row.value))continue;
   const id=key(row.item),existing=merged.get(id);
   merged.set(id,existing?{...existing,status:'watched',watchedAt:existing.watchedAt||new Date(row.at||0).toISOString()}
    :{...row.item,status:'watched',watchedAt:new Date(row.at||0).toISOString()});
   effectiveNotes[id]={...effectiveNotes[id],rating:row.value==='like'?'9':'1'};
  }
  notes=effectiveNotes;seeds=selectTasteSeeds([...merged.values()],notes);
 }
 const adjustments=normalizeTasteAdjustments(tasteAdjustments);
 const vetoedGenres=new Set(Object.entries(adjustments.genres).filter(([,row])=>row.mode==='veto').map(([name])=>name));
 const vetoedActors=new Set(Object.entries(adjustments.actors).filter(([,row])=>row.mode==='veto').map(([name])=>name));
 const boostedGenres=new Map(Object.entries(adjustments.genres).filter(([,row])=>row.mode==='boost'));
 const boostedActors=new Map(Object.entries(adjustments.actors).filter(([,row])=>row.mode==='boost'));
 // Fim do auto-recomendado: qualquer feedback (gostei, não combina ou já
 // assisti) tira o título dos candidatos; ele continua valendo como semente.
 const excluded=new Set([...items.map(key),...dismissed,...Object.entries(feedback||{}).filter(([,row])=>['like','dislike','seen'].includes(row?.value)).map(([id])=>id)]);
 const unique=new Map();
 for(const candidate of candidates||[])if(valid(candidate)&&!(Date.parse(candidate.released||'')>now)&&!(Number(candidate.year)>new Date(now).getFullYear())&&!excluded.has(key(candidate))&&!unique.has(key(candidate))
  &&!genres(candidate).some(genre=>vetoedGenres.has(normalize(genre)))
  &&!(candidate.cast||[]).some(name=>vetoedActors.has(normalize(name))))unique.set(key(candidate),candidate);
 const choices=[...unique.values()];const vectors=weightedVectors([...seeds,...choices]);
 // Recência pesa a semente (feedback/assistido recente vale mais, com
 // decaimento e piso — ver recencyWeight). Nota baixa vira semente negativa
 // com força proporcional a quão baixa ela é.
 const seedData=seeds.map((item,i)=>{const rating=preference(item,notes),seen=item.status==='watched'||item.watchedEpisodes>0,recent=recencyWeight(item.watchedAt||item.addedAt,now);
  return {item,vector:vectors[i],negative:rating!==null&&rating<=4,
   weight:(rating!==null?Math.max(.2,rating/5):seen?1:.3)*recent,
   negativeWeight:rating!==null?Math.max(.25,Math.min(1,(5-rating)/4))*recent:0};});
 const tasteProfile=profile||buildTasteProfile({items,feedback,notes,now,adjustments,limit:50});
 const favorites=favoriteActors(tasteProfile,seedData);
 const ranked=choices.map((item,index)=>{
  const vector=vectors[seeds.length+index];let total=0,weight=0,best=null,bestScore=0,penaltyTotal=0,penaltyWeight=0;
  for(const seed of seedData){const score=similarity(vector,seed.vector);
   if(seed.negative){penaltyTotal+=score*seed.negativeWeight;penaltyWeight+=seed.negativeWeight;continue;}
   total+=score*seed.weight;weight+=seed.weight;if(score*seed.weight>bestScore){bestScore=score*seed.weight;best=seed;}}
  // Penalidade de nota baixa normalizada pela soma dos pesos negativos:
  // muitas sementes ruins não afundam o candidato além do teto de 0,6.
  const penalty=penaltyWeight?penaltyTotal/penaltyWeight*.6:0;
  const signals=[];
  const cast=(item.cast||[]).slice(0,5);
  // Ator favorito como feature própria, com bônus limitado.
  let favoriteBonus=0;const favoriteHits=[];
  for(const name of cast){const favorite=favorites.get(normalize(name));if(!favorite)continue;
   const bonus=Math.min(.09,.03+.025*(favorite.titles-1));favoriteHits.push({name,titles:favorite.titles,example:favorite.example,bonus});favoriteBonus+=bonus;}
  favoriteBonus=Math.min(.12,favoriteBonus);
  // Ajuste manual do perfil: boost de gênero/ator soma pouco e com teto;
  // veto já excluiu o candidato lá em cima.
  const boostGenre=genres(item).find(genre=>boostedGenres.has(normalize(genre)));
  const boostActor=cast.find(name=>boostedActors.has(normalize(name)));
  const adjustmentBonus=Math.min(.11,(boostGenre?.07:0)+(boostActor?.07:0));
  const qualityBonus=imdbQualityBonus(item.imdbRating);
  if(qualityBonus)signals.push({kind:'quality',label:`IMDb ${String(item.imdbRating).replace('.',',')}`,contribution:qualityBonus});
  // Explicação multi-sinal fiel ao cálculo: cada parte citada corresponde a
  // um token que de fato contribuiu na similaridade com a melhor semente
  // (contribuição medida no vetor), ao bônus de ator favorito ou ao boost
  // manual. Sinal que não pesou não é citado.
  const parts=[];
  if(best&&weight){
   const share=token=>(vector.get(token)||0)*(best.vector.get(token)||0)*best.weight/weight;
   const sharedGenres=genres(item).filter(genre=>genres(best.item).some(other=>normalize(other)===normalize(genre)))
    .map(genre=>({genre,contribution:share('g:'+normalize(genre))})).filter(row=>row.contribution>.0015)
    .sort((a,b)=>b.contribution-a.contribution).slice(0,2);
   for(const {genre,contribution}of sharedGenres){
    const boosted=boostGenre&&normalize(boostGenre)===normalize(genre);
    signals.push({kind:'genre',label:genreLabel(genre),contribution,seed:best.item.name});
    if(boosted)signals.push({kind:'boost-genre',label:genreLabel(genre),contribution:.07});
    parts.push({text:genreLabel(genre)+(boosted?' (destacado por você)':''),contribution:contribution+(boosted?adjustmentBonus:0),seed:best.item.name});}
   const sharedThemes=titleThemes(item).filter(theme=>titleThemes(best.item).includes(theme))
    .map(theme=>({theme,contribution:share('t:'+theme)})).filter(row=>row.contribution>.0015)
    .sort((a,b)=>b.contribution-a.contribution).slice(0,2);
   if(sharedThemes.length){const contribution=sharedThemes.reduce((sum,row)=>sum+row.contribution,0);
    signals.push({kind:'theme',label:sharedThemes.map(row=>themeLabel(row.theme)).join(', '),contribution,seed:best.item.name});
    parts.push({text:'tema de '+sharedThemes.map(row=>themeLabel(row.theme)).join(' e '),contribution,seed:best.item.name});}
   const sharedDirector=(item.directors||[]).find(name=>(best.item.directors||[]).some(other=>normalize(other)===normalize(name)));
   if(sharedDirector){const contribution=share('d:'+normalize(sharedDirector));
    if(contribution>.0015){signals.push({kind:'director',label:sharedDirector,contribution,seed:best.item.name});
     parts.push({text:'direção de '+sharedDirector,contribution,seed:best.item.name});}}
   const sharedActor=cast.find(name=>(best.item.cast||[]).some(actor=>normalize(actor)===normalize(name)));
   const favorite=favoriteHits.sort((a,b)=>b.bonus-a.bonus)[0];
   const actorName=favorite?.name||sharedActor;
   if(actorName){
    const tokenContribution=sharedActor&&normalize(sharedActor)===normalize(actorName)?share('a:'+normalize(actorName)):0;
    const boosted=boostActor&&normalize(boostActor)===normalize(actorName);
    const contribution=tokenContribution+(favorite?favorite.bonus:0);
    if(contribution>.0015||boosted){
     signals.push({kind:favorite?'favorite-actor':'actor',label:actorName,contribution,seed:favorite?.example||best.item.name});
     if(boosted)signals.push({kind:'boost-actor',label:actorName,contribution:.07});
     parts.push({text:boosted?`ator que você destacou (${actorName})`:favorite?`seu ator favorito ${actorName}`:`ator em comum (${actorName})`,
      contribution:contribution+(boosted?adjustmentBonus:0),seed:favorite&&normalize(favorite.example||'')!==normalize(best.item.name)?favorite.example:best.item.name});}
   }
  }else if(favoriteHits.length){
   const favorite=favoriteHits.sort((a,b)=>b.bonus-a.bonus)[0];
   signals.push({kind:'favorite-actor',label:favorite.name,contribution:favorite.bonus,seed:favorite.example});
   parts.push({text:`seu ator favorito ${favorite.name}`,contribution:favorite.bonus,seed:favorite.example});
  }
  if(boostGenre&&!parts.some(part=>normalize(part.text).includes(normalize(genreLabel(boostGenre))))){
   signals.push({kind:'boost-genre',label:genreLabel(boostGenre),contribution:.07});
   parts.push({text:`gênero que você destacou (${genreLabel(boostGenre)})`,contribution:.07,seed:null});}
  if(boostActor&&!parts.some(part=>normalize(part.text).includes(normalize(boostActor)))){
   signals.push({kind:'boost-actor',label:boostActor,contribution:.07});
   parts.push({text:`ator que você destacou (${boostActor})`,contribution:.07,seed:null});}
  parts.sort((a,b)=>b.contribution-a.contribution);
  const chosen=parts.slice(0,3);
  let reason;
  if(!chosen.length)reason='Uma descoberta do catálogo para ampliar suas opções.';
  else{
   const main=chosen.filter(part=>!part.seed||part.seed===best?.item.name);
   const extra=chosen.filter(part=>part.seed&&part.seed!==best?.item.name);
   const clauses=[];
   if(main.length)clauses.push(main.map(part=>part.text).join(' + ')+(main.some(part=>part.seed)?` — como em ${best.item.name}`:''));
   for(const part of extra)clauses.push(`${part.text} — como em ${part.seed}`);
   reason=clauses.join('; ')+'.';
   reason=reason.charAt(0).toUpperCase()+reason.slice(1);
  }
  signals.sort((a,b)=>Math.abs(b.contribution)-Math.abs(a.contribution));
  return {...item,poster:trustedArtwork(item.poster),recommendationReason:reason,recommendationSignals:signals,
   affinity:(weight?total/weight:0)-penalty+favoriteBonus+adjustmentBonus+qualityBonus,providerOrder:index};
 }).sort((a,b)=>b.affinity-a.affinity||a.providerOrder-b.providerOrder);
 const selected=[],usedGenres=new Map();const remaining=[...ranked];
 while(remaining.length&&selected.length<limit){let index=remaining.findIndex(item=>(usedGenres.get(normalize(genres(item)[0]))||0)<4);if(index<0)index=0;const [item]=remaining.splice(index,1);selected.push(item);const genre=normalize(genres(item)[0]);usedGenres.set(genre,(usedGenres.get(genre)||0)+1);}
 return selected;
}
async function json(fetcher,url){const response=await fetcher(url,{signal:AbortSignal.timeout(12000),headers:{Accept:'application/json'}});if(!response.ok)throw Error('Catálogo indisponível.');return response.json();}
export class RecommendationEngine {
 constructor({storage,fetcher=fetch,details=getTitleDetails,bridge,now=Date.now}={}){this.storage=storage;this.fetcher=(...args)=>fetcher(...args);this.details=details;this.bridge=bridge;this.now=now;this.inFlight=null;this.page=0;}
 read(key,fallback){try{return JSON.parse(this.storage?.getItem(key)||'null')||fallback;}catch{return fallback;}}
 save(key,value){try{this.storage?.setItem(key,JSON.stringify(value));}catch{}}
 async catalog(force=false,preferred=[]){
  const genreKey=preferred.slice(0,2).sort().join('|');const cached=this.read('cena.discovery.catalog.v1',null);if(!force&&cached&&cached.genreKey===genreKey&&this.now()-cached.at<12*3600000)return cached;
  let rows=[];let source='Cinemeta';
  const skip=force?100*(this.page++%4+1):0;
  const requests=['movie','series'].flatMap(type=>['',...preferred.slice(0,2)].map(genre=>({type,url:`https://v3-cinemeta.strem.io/catalog/${type}/top/${genre?'genre='+encodeURIComponent(genre)+'&':''}skip=${skip}.json`})));
  const results=await Promise.allSettled(requests.map(request=>json(this.fetcher,request.url)));
  for(let i=0;i<results.length;i++)if(results[i].status==='fulfilled')for(const meta of results[i].value.metas||[]){const type=requests[i].type;const item={id:meta.imdb_id||meta.id,type:meta.type||type,name:meta.name,originalName:meta.name,year:String(meta.releaseInfo||meta.year||'').slice(0,4),released:meta.released||'',poster:trustedArtwork(meta.poster),genres:meta.genres||[],description:meta.description||'',imdbRating:meta.imdbRating??null,imdbRatingAt:Date.now(),cast:meta.cast||[],directors:meta.director?Array.isArray(meta.director)?meta.director:[meta.director]:[],source:'Cinemeta',sourceUrl:`https://www.imdb.com/title/${meta.imdb_id||meta.id}/`};if(valid(item)&&item.name)rows.push(item);}
  if(!rows.length){if(cached)return {...cached,stale:true};throw Error('Não consegui consultar opções agora. Confira a internet e tente novamente.');}
  if(cached?.genreKey===genreKey)rows.push(...cached.items);
  const value={at:this.now(),genreKey,items:['movie','series'].flatMap(type=>[...new Map(rows.filter(item=>item.type===type).map(item=>[key(item),item])).values()].slice(0,500)),source};this.save('cena.discovery.catalog.v1',value);return value;
 }
 // 100 melhores por nota IMDb (via Cinemeta): ordena o catálogo já em cache por
 // imdbRating decrescente — o desempate mantém a ordem do Cinemeta, pois o
 // sort é estável — e devolve os 100 primeiros com a posição (topRank).
 // Exclui títulos dispensados / com qualquer feedback (gostei incluído: nada
 // de recomendar o que a pessoa já marcou) e os passados em `exclude`
 // (ex.: já salvos), como as outras listas fazem. Não faz nenhuma chamada
 // nova: reutiliza o cache de 12h de catalog().
 async topRated(type,{exclude=[]}={}){
  if(!['movie','series'].includes(type))throw Error('Tipo inválido.');
  const catalog=await this.catalog(false,[]);
  const dismissed=new Set([...this.read('cena.discovery.dismissed.v1',[]),...Object.entries(this.read('cena.feedback.v1',{})).filter(([,row])=>['like','dislike','seen'].includes(row?.value)).map(([key])=>key),...exclude]);
  const score=item=>{const value=Number(item.imdbRating);return Number.isFinite(value)?value:-1;};
  const seen=new Set(),rows=[];
  for(const item of catalog.items){
   if(item.type!==type||dismissed.has(key(item))||seen.has(key(item)))continue;
   seen.add(key(item));rows.push(item);
  }
  rows.sort((a,b)=>score(b)-score(a));
  return {items:rows.slice(0,100).map((item,index)=>({...item,topRank:index+1})),at:catalog.at,stale:Boolean(catalog.stale),source:catalog.source};
 }
 async recommend(items,{force=false,exclude=[]}={}){
  if(this.inFlight){if(!force)return this.inFlight;await this.inFlight.catch(()=>{});}
  this.inFlight=this.run(items,force,exclude).finally(()=>{this.inFlight=null;});return this.inFlight;
 }
 async run(items,force,exclude=[]){
  const notes=this.read('cena.story.notes.v1',{}),feedback=this.read('cena.feedback.v1',{});
  const liked=Object.values(feedback).filter(row=>row&&valid(row.item)&&['like','dislike'].includes(row.value));for(const row of liked)notes[key(row.item)]={...notes[key(row.item)],rating:row.value==='like'?'9':'1'};
  const tastes=[...new Map([...items,...liked.map(row=>({...row.item,status:'watched',watchedAt:new Date(row.at||0).toISOString()}))].map(item=>[key(item),item])).values()];
  const seeds=selectTasteSeeds(tastes,notes),profiles=this.read('cena.discovery.profiles.v1',{}),rich=[];
  let cursor=0;await Promise.all(Array.from({length:3},async()=>{while(cursor<seeds.length){const seed=seeds[cursor++],saved=profiles[key(seed)];let metadata=saved&&this.now()-saved.at<30*86400000?saved.item:null;if(!metadata)try{metadata=await this.details(seed);if(metadata.id!==seed.id||metadata.type!==seed.type)metadata=null;else profiles[key(seed)]={at:this.now(),item:metadata};}catch{}rich.push({...seed,...metadata,status:seed.status,watchedEpisodes:seed.watchedEpisodes});}}));
  this.save('cena.discovery.profiles.v1',Object.fromEntries(Object.entries(profiles).sort((a,b)=>b[1].at-a[1].at).slice(0,100)));
  const adjustments=readTasteAdjustments(this.storage);
  const vetoed=new Set(Object.entries(adjustments.genres).filter(([,row])=>row.mode==='veto').map(([name])=>name));
  const counts=new Map();for(const seed of rich)if(preference(seed,notes)===null||preference(seed,notes)>=5)for(const genre of genres(seed))if(!vetoed.has(normalize(genre)))counts.set(genre,(counts.get(genre)||0)+1);
  const boosted=Object.values(adjustments.genres).filter(row=>row.mode==='boost').map(row=>row.label).filter(label=>genreNames[normalize(label)]||counts.has(label));
  const preferred=[...new Set([...boosted,...[...counts].sort((a,b)=>b[1]-a[1]).map(([genre])=>genre)])].slice(0,2);
  const catalog=await this.catalog(force,preferred),dismissed=[...this.read('cena.discovery.dismissed.v1',[]),...Object.entries(feedback).filter(([,row])=>['like','dislike','seen'].includes(row?.value)).map(([key])=>key)];
  const profile=buildTasteProfile({items:tastes,feedback,notes,now:this.now(),adjustments,limit:50});
  const countsByType={movie:0,series:0};const ranked=rankRecommendations(items,catalog.items,{notes,seeds:rich,limit:1000,dismissed:[...dismissed,...exclude],now:this.now(),feedback,tasteAdjustments:adjustments,profile}).filter(item=>countsByType[item.type]++<30);
  return {items:ranked,at:catalog.at,stale:Boolean(catalog.stale),source:catalog.source,seedCount:rich.length};
 }
 dismiss(item){const values=this.read('cena.discovery.dismissed.v1',[]);this.save('cena.discovery.dismissed.v1',[...new Set([...values,key(item)])].slice(-500));}
}

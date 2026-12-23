// Alberta no Refinar (0.28.53): a curadoria é dela, no aparelho.
//
// Cascata gratuita, parando na primeira que entrega o piso:
//   1. Alberta local — entende o estilo do título escolhido (temas do
//      enredo, gêneros, direção/elenco, época e nota), respeita o perfil
//      de gosto salvo no aparelho e ranqueia os candidatos verificados.
//      Custo zero, funciona offline, é o piso que garante ≥6 sempre que
//      o bolo de candidatos tem ≥6 títulos novos.
//   2. Gemini só de reserva — chamado apenas se a Alberta local não
//      fechar o piso de seis (bolo fino), e só entre candidatos que ela
//      ainda não escolheu. Nunca é o protagonista, nunca repete as
//      "Sugestões do CENA" nem as escolhas da Alberta.
//   3. Se ainda faltar, completa do ranking local restante com selo
//      honesto "completado pelo seu perfil" — lista curta só aparece se
//      o bolo inteiro de candidatos novos for menor que seis, e aí a UI
//      diz isso em vez de inventar título.
//
// Motivo específico sempre: cada título diz por que combina com o estilo
// do escolhido (tema/gênero/pessoa em comum + trecho real da própria
// sinopse + nota quando existe), nunca frase genérica repetida.
import {narrativeTopics,topicLabel,storyText,evidenceFor} from './similarity-criteria.js';
import {titleThemes,themeLabel,titleGenres,normalizeTaste,normalizeTasteAdjustments} from './taste-features.js';

export const ALBERTA_FLOOR=6;
export const ALBERTA_LIMIT=10;
const key=item=>`${item.type}:${item.id}`;
const genrePt={'sci-fi':'ficção científica','science fiction':'ficção científica',action:'ação',adventure:'aventura',drama:'drama',horror:'terror',thriller:'suspense',comedy:'comédia',romance:'romance',fantasy:'fantasia',animation:'animação',crime:'crime',mystery:'mistério',western:'faroeste',war:'guerra',history:'história',family:'família',biography:'biografia',documentary:'documentário',musical:'musical',sport:'esporte'};
const genreLabelPt=genre=>genrePt[normalizeTaste(genre)]||String(genre||'').toLowerCase();
const people=item=>[...(item.directors||[]),...(item.cast||[])].map(name=>String(name||'').trim()).filter(Boolean);
const ratingOf=item=>{const value=Number(item.imdbRating);return Number.isFinite(value)&&value>0?value:null;};

// O estilo do título escolhido, lido dos dados reais dele.
export function seedStyle(seed){
 const topics=[...new Set(narrativeTopics(seed))];
 const themes=[...new Set(titleThemes(seed))].filter(theme=>!topics.includes(theme));
 const genres=titleGenres(seed);
 const directors=(seed.directors||[]).map(name=>String(name).trim()).filter(Boolean);
 const cast=(seed.cast||[]).map(name=>String(name).trim()).filter(Boolean).slice(0,5);
 const year=/^\d{4}$/.test(String(seed.year||''))?Number(seed.year):null;
 return {name:String(seed.name||''),topics,themes,genres,directors,cast,year,decade:year?Math.floor(year/10)*10:null,rating:ratingOf(seed)};
}
export function styleSummary(style){
 const parts=[];
 if(style.genres.length)parts.push(style.genres.slice(0,3).map(genreLabelPt).join(', '));
 const labels=[...style.topics.map(topicLabel),...style.themes.map(themeLabel)];
 if(labels.length)parts.push(labels.slice(0,3).join(', '));
 if(style.directors.length)parts.push('direção de '+style.directors[0]);
 if(style.decade)parts.push('anos '+style.decade);
 return parts.length?`Entendi o estilo de ${style.name}: ${parts.join(' · ')}. Escolhi títulos novos nesse mesmo espírito, sem repetir as Sugestões do CENA.`:`Escolhi títulos novos no espírito de ${style.name}, sem repetir as Sugestões do CENA.`;
}
function excerpt(item,sharedTopics){
 const quote=(sharedTopics.map(topic=>evidenceFor(item,topic)).find(Boolean)||storyText(item)).replace(/\s+/g,' ').trim();
 if(!quote)return '';
 const sentence=quote.split(/(?<=[.!?])\s+/).find(part=>part.length>=40)||quote;
 return sentence.length>130?sentence.slice(0,127).replace(/\s+\S*$/,'')+'…':sentence;
}
// Motivo próprio deste título contra o estilo do escolhido. A abertura
// muda conforme o sinal mais forte (pessoa > tema > gênero), então dois
// títulos do mesmo tema não leem a mesma frase.
export function albertaReason(style,item){
 const itemTopics=narrativeTopics(item),sharedTopics=style.topics.filter(topic=>itemTopics.includes(topic));
 const itemThemes=titleThemes(item),sharedThemes=style.themes.filter(theme=>itemThemes.includes(theme));
 const itemGenres=titleGenres(item),sharedGenres=style.genres.filter(genre=>itemGenres.some(other=>normalizeTaste(other)===normalizeTaste(genre)));
 const seedPeople=new Set([...style.directors,...style.cast].map(normalizeTaste));
 const sharedPeople=people(item).filter(name=>seedPeople.has(normalizeTaste(name)));
 const sharedDirector=sharedPeople.find(name=>style.directors.some(other=>normalizeTaste(other)===normalizeTaste(name)));
 const rating=ratingOf(item);
 let head;
 if(sharedDirector)head=`Mesma direção de ${style.name} (${sharedDirector})`;
 else if(sharedPeople.length)head=`Com ${sharedPeople[0]}, que também está em ${style.name}`;
 else if(sharedTopics.length)head=`Mesmo espírito de ${style.name}: ${sharedTopics.slice(0,2).map(topicLabel).join(' e ')}`;
 else if(sharedThemes.length)head=`No clima de ${style.name}: ${sharedThemes.slice(0,2).map(themeLabel).join(' e ')}`;
 else if(sharedGenres.length)head=`Mesmo estilo de ${style.name}: ${sharedGenres.slice(0,2).map(genreLabelPt).join(' e ')}`;
 else head=`Parente próximo de ${style.name} pelo enredo`;
 const own=[...new Set(itemGenres.map(genreLabelPt))].slice(0,2).join(' e ');
 const bits=[head];
 if(own&&!head.includes(own))bits.push(own);
 if(rating)bits.push('nota IMDb '+rating.toFixed(1).replace('.',','));
 const quote=excerpt(item,sharedTopics);
 if(quote)bits.push(`“${quote}”`);
 return bits.join(' · ')+'.';
}
function scorePick(style,item,adjustments){
 const itemTopics=narrativeTopics(item),sharedTopics=style.topics.filter(topic=>itemTopics.includes(topic)).length;
 const itemThemes=titleThemes(item),sharedThemes=style.themes.filter(theme=>itemThemes.includes(theme)).length;
 const itemGenres=titleGenres(item),sharedGenres=style.genres.filter(genre=>itemGenres.some(other=>normalizeTaste(other)===normalizeTaste(genre))).length;
 const seedPeople=new Set([...style.directors,...style.cast].map(normalizeTaste));
 const sharedPeople=people(item).filter(name=>seedPeople.has(normalizeTaste(name))).length;
 const rating=ratingOf(item);
 let score=(Number(item.affinity)||0)+sharedTopics*2.2+sharedThemes*1.4+sharedGenres*.9+sharedPeople*1.8;
 if(rating)score+=Math.max(0,rating-6)*.35;
 if(style.decade&&/^\d{4}$/.test(String(item.year||''))&&Math.floor(Number(item.year)/10)*10===style.decade)score+=.3;
 if(item.poster)score+=.25;
 // Perfil de gosto do aparelho: destacar sobe, veto sai da lista.
 for(const genre of itemGenres){
  const mode=adjustments.genres[normalizeTaste(genre)]?.mode;
  if(mode==='veto')return null;
  if(mode==='boost')score+=.8;
 }
 for(const name of people(item)){
  const mode=adjustments.actors[normalizeTaste(name)]?.mode;
  if(mode==='veto')return null;
  if(mode==='boost')score+=.8;
 }
 return score;
}
// Seleção local da Alberta: só títulos novos (fora das Sugestões do CENA,
// fora do escolhido, fora dos vetados/não-combina), ranqueados pelo
// estilo, com motivo específico e nunca repetido na lista.
export function selectAlbertaPicks(result,{limit=ALBERTA_LIMIT,excludedKeys=new Set(),adjustments=null}={}){
 const style=seedStyle(result.seed);
 const manual=normalizeTasteAdjustments(adjustments);
 const shown=new Set((result.items||[]).map(key));
 const pool=(result.candidates||[]).filter(item=>item&&key(item)!==key(result.seed)&&!shown.has(key(item))&&!excludedKeys.has(key(item)));
 const ranked=pool.map((item,index)=>({item,index,score:scorePick(style,item,manual)})).filter(row=>row.score!==null)
  .sort((a,b)=>b.score-a.score||a.index-b.index);
 const items=ranked.slice(0,limit).map(row=>({...row.item,refinementSource:'alberta',recommendationReason:albertaReason(style,row.item)}));
 const seen=new Set();
 for(const item of items){
  if(seen.has(item.recommendationReason))
   item.recommendationReason=item.recommendationReason.replace(/\.$/,'')+` (${item.name}${item.year?', '+item.year:''}).`;
  seen.add(item.recommendationReason);
 }
 return {style,items,poolSize:pool.length,ranked:ranked.map(row=>row.item)};
}
// Cascata completa. `reserve` é o Gemini (opcional): recebe um resultado
// cujas `items` já incluem CENA + Alberta, para ele nunca repetir
// nenhuma das duas listas, e devolve escolhas novas ou lança erro.
export async function refineWithAlberta(result,{query='',reserve=null,excludedKeys=new Set(),adjustments=null,limit=ALBERTA_LIMIT}={}){
 const local=selectAlbertaPicks(result,{limit,excludedKeys,adjustments});
 const items=[...local.items];
 let reserveUsed=false,reserveError=null;
 if(items.length<ALBERTA_FLOOR&&typeof reserve==='function'){
  reserveUsed=true;
  try{
   const rows=await reserve({...result,items:[...(result.items||[]),...items]},query);
   const taken=new Set([...(result.items||[]).map(key),...items.map(key)]);
   for(const row of rows||[]){
    if(items.length>=limit)break;
    if(!row||taken.has(key(row))||excludedKeys.has(key(row)))continue;
    taken.add(key(row));
    // Motivo do reserva só entra se for específico; genérico/curto é
    // trocado pelo motivo local montado dos dados reais do título.
    const reason=typeof row.recommendationReason==='string'&&row.recommendationReason.trim().length>=40
     ?row.recommendationReason.trim():albertaReason(local.style,row);
    items.push({...row,refinementSource:'gemini-reserva',recommendationReason:reason});
   }
  }catch(error){reserveError=error;}
 }
 // Complemento honesto do ranking local restante (selo próprio na UI).
 if(items.length<ALBERTA_FLOOR){
  const taken=new Set(items.map(key));
  for(const row of local.ranked){
   if(items.length>=ALBERTA_FLOOR)break;
   if(taken.has(key(row)))continue;
   taken.add(key(row));
   items.push({...row,refinementSource:'alberta-perfil',recommendationReason:albertaReason(local.style,row)});
  }
 }
 const seen=new Set();
 for(const item of items){
  if(seen.has(item.recommendationReason))
   item.recommendationReason=item.recommendationReason.replace(/\.$/,'')+` (${item.name}${item.year?', '+item.year:''}).`;
  seen.add(item.recommendationReason);
 }
 return {items,style:local.style,summary:styleSummary(local.style),floorMet:items.length>=ALBERTA_FLOOR,poolSize:local.poolSize,reserveUsed,reserveError};
}

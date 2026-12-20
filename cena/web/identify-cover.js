import {promotionalCoverText,geometricCoverReading,prepareCoverReading} from './cover-reading.js';
import { searchPublicTitles, titleFromEntity } from './search-public.js';
import {trustedArtwork} from './artwork.js';

export const normalizeTitle = text => String(text || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');
const cache = new Map();

// Etapas reais do Capturar, na ordem em que acontecem. O fluxo emite cada
// uma via onStage só quando ela realmente começa (ver identifyCover e
// verifyCameraTitles); nada acende por temporizador. A comparação visual
// no aparelho (compareCovers) continua a etapa 'comparando-capas': a UI
// pode reemitir o mesmo id ao chamá-la e só marcar tudo concluído quando
// o resultado visual voltar (ou quando ele não for acontecer).
export const CAPTURE_STAGES=Object.freeze([
 {id:'lendo-texto',label:'Lendo o texto da capa'},
 {id:'buscando-candidatos',label:'Buscando candidatos'},
 {id:'comparando-capas',label:'Comparando as capas'},
].map(stage=>Object.freeze(stage)));

// Estado puro de cada etapa para a UI desenhar check/ativo/pendente a
// partir da etapa atual. Sem etapa atual (null/desconhecida), tudo pendente.
// A UI deve aplicar de forma monotônica: etapa já acesa nunca apaga.
export function captureStageStates(activeStage){
 const active=CAPTURE_STAGES.findIndex(stage=>stage.id===activeStage);
 return CAPTURE_STAGES.map((stage,index)=>({...stage,
  state:active<0?'pending':index<active?'done':index===active?'active':'pending'}));
}

// Emissor interno: cada etapa no máximo uma vez por chamada, callback
// opcional e um erro da UI nunca quebra a identificação.
function stageEmitter(onStage){
 const seen=new Set();
 return stage=>{
  if(typeof onStage!=='function'||seen.has(stage))return;
  seen.add(stage);
  try{onStage(stage);}catch{/* a UI não pode derrubar a identificação */}
 };
}

// Limiares reais já usados no app: 0,72 é a confiança que dispensa a
// segunda análise (Gemini) e 0,04 é a margem sobre o segundo colocado
// exigida para tratar o primeiro como resposta. O selo "Mais provável"
// usa os dois juntos: sem certeza sustentada, sem selo.
export const MOST_PROBABLE_MIN_SCORE=.72;
export const MOST_PROBABLE_MIN_MARGIN=.04;

// Melhor correspondência digna do selo "Mais provável", ou null.
// Exige score >= 0,72, margem >= 0,04 sobre o segundo (candidato único
// dispensa margem) e título nem parcial nem ambíguo. Não muta a lista.
export function mostProbable(results){
 if(!Array.isArray(results))return null;
 const byId=new Map();
 for(const item of results){
  if(!item||!Number.isFinite(item.matchScore))continue;
  const key=item.id?`${item.type||''}:${item.id}`:item;
  if(!byId.has(key)||byId.get(key).matchScore<item.matchScore)byId.set(key,item);
 }
 const [best,second]=[...byId.values()].sort((a,b)=>b.matchScore-a.matchScore);
 if(!best||best.matchScore<MOST_PROBABLE_MIN_SCORE||best.partialTitle||best.ambiguousTitle)return null;
 if(second&&best.matchScore-second.matchScore+1e-9<MOST_PROBABLE_MIN_MARGIN)return null;
 return best;
}
const noEnrichment=async item=>item;

const titleStops=new Set(['a','o','as','os','um','uma','de','da','do','das','dos','e','em','no','na','the','of','and','a','an','in','to','it','is']);
const titleWords=text=>String(text||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().match(/[a-z0-9]+/g)||[];
const meaningful=text=>titleWords(text).filter(word=>word.length>=3&&!titleStops.has(word));
const coverLabels=item=>[item.name,item.originalName,item.localWikiTitle,item.wikiTitle,...(item.aliases||[])].filter(Boolean);
export function completeCoverPhrases(lines){
 const clean=[...new Set(lines.filter(x=>typeof x==='string').map(x=>x.trim()).filter(x=>x&&x.length<=150))].slice(0,24),joined=[];
 for(let i=0;i<clean.length;i++)for(let n=2;n<=3&&i+n<=clean.length;n++){
  const group=clean.slice(i,i+n);if(group.every(x=>titleWords(x).length<=5)&&group.join(' ').length<=100){joined.push(group.join(' '));if(n===2)joined.push([...group].reverse().join(' '));}
 }
 return [...new Set([...clean,...joined])].filter(x=>meaningful(x).length>=2&&titleWords(x).length<=12&&!/https?:|www\.|copyright|directed by|starring|produced by/i.test(x));
}
function phraseAgreement(item,phrase){
 const wanted=meaningful(phrase);if(!wanted.length)return 0;
 return Math.max(0,...coverLabels(item).map(label=>{
  const raw=titleWords(label),words=[...meaningful(label)];for(let i=0;i<raw.length;i++)for(let n=2;n<=3&&i+n<=raw.length;n++)words.push(raw.slice(i,i+n).join(''));
  const hits=wanted.filter(word=>words.some(other=>word===other||/^[a-z]{3,}[0-9]$/.test(word)&&word.slice(0,-1)===other||word.length>=5&&other.length>=5&&similarity(word,other)>=.78)).length,coverage=hits/wanted.length;
  const fuzzy=hits>=2&&coverage>=.5&&similarity(phrase,label)>=.35?.78:0;
  return Math.max(similarity(phrase,label),coverage===1&&wanted.length>=2?.9:fuzzy);
 }));
}
export function coverTitlePhrase(lines){
 lines=lines.filter(line=>!promotionalCoverText(line));
 if(/^(?:\d{1,4}|\d{1,2}:\d{2})$/.test(String(lines[0]||'').trim()))return String(lines[0]).trim();
 const primary=lines.find(x=>typeof x==='string'&&meaningful(x).length)||'',anchor=meaningful(primary);
 const primaryWords=titleWords(primary);
 if(primaryWords.length>=2&&!titleStops.has(primaryWords.at(-1)))return primary;
 const phrases=completeCoverPhrases(lines).filter(phrase=>anchor.some(word=>meaningful(phrase).some(other=>similarity(word,other)>=.78))&&!/\b\d{1,2}:\d{2}\b/.test(phrase)&&/\b(a|o|ao|de|da|do|dos|das|em|no|na|the|of|and|it|its|me|you|are)\b/i.test(phrase));
 // Prefer the original full phrase. Assemble adjacent short OCR lines only when necessary.
 return phrases.find(phrase=>lines.includes(phrase)&&meaningful(phrase).length>=2)||phrases.sort((a,b)=>Number(titleStops.has(titleWords(a).at(-1)))-Number(titleStops.has(titleWords(b).at(-1))))[0]||'';
}
function contradictsCover(item,lines){
 const phrase=coverTitlePhrase(lines),words=coverLabels(item).flatMap(meaningful),anchors=meaningful(phrase);
 const anchored=anchors.some(word=>words.some(other=>word===other||word.length>=5&&other.length>=5&&similarity(word,other)>=.78));
 if(!phrase||!anchored||phraseAgreement(item,phrase)>=.72)return false;
 // A large-font fragment must not veto a fuller, independently matching title phrase.
 const fuller=completeCoverPhrases(lines).some(candidate=>meaningful(candidate).length>anchors.length&&!promotionalCoverText(candidate)&&!/\b\d{1,2}:\d{2}\b/.test(candidate)&&anchors.every(anchor=>meaningful(candidate).some(word=>similarity(anchor,word)>=.78))&&phraseAgreement(item,candidate)>=.72);
 return !fuller;
}

// Única porta para a busca no catálogo Cinemeta (antes duplicada entre a
// evidência regional e as variantes de OCR). Devolve os metas crus com id
// de catálogo válido; quem chama mapeia para o seu formato.
async function searchCinemetaCatalog(query,type,fetcher){
 const response=await fetcher(`https://v3-cinemeta.strem.io/catalog/${type}/top/search=${encodeURIComponent(query)}.json`,{signal:AbortSignal.timeout(10000),headers:{Accept:'application/json'}});
 if(!response.ok)throw Error('Catálogo indisponível');
 return ((await response.json()).metas||[]).filter(meta=>/^tt\d{5,12}$/.test(meta.imdb_id||meta.id||''));
}

// Cinemeta indexes regional titles even when its returned display name is English.
// A unique full-phrase result must also occur in a separate distinctive-word query.
// This is a catalog clue, never proof that the image belongs to that film.
export async function localizedCoverEvidence(phrase,fetcher=fetch){
 const words=titleWords(phrase);while(words.length&&titleStops.has(words[0]))words.shift();
 const query=words.join(' '),tokens=meaningful(query);if(tokens.length<2||query.length>100)return [];
 const read=text=>searchCinemetaCatalog(text,'movie',fetcher);
 try{const rows=await read(query);if(rows.length!==1)return [];const id=rows[0].imdb_id||rows[0].id;
  const supporting=await read(tokens[0]);if(!supporting.some(row=>(row.imdb_id||row.id)===id))return [];
  const meta=rows[0];return [{id,type:'movie',name:meta.name||'',originalName:meta.name||'',year:String(meta.releaseInfo||'').slice(0,4),poster:trustedArtwork(meta.poster),description:meta.description||'',aliases:[],source:'Cinemeta',localizedCoverClue:true}];
 }catch{return [];}
}


async function enrichCoverPool(rows,constraint,enrich,rank=item=>scoreCover(item,[constraint])){
 const unique=new Map();for(const item of rows){const key=`${item.type}:${item.id}`,old=unique.get(key);unique.set(key,{...old,...item,aliases:[...new Set([...(old?.aliases||[]),...(item.aliases||[])])]});}
 const candidates=[...unique.values()].sort((a,b)=>rank(b)-rank(a));
 if(!constraint)return candidates;
 const selected=candidates.filter(item=>phraseAgreement(item,constraint)<.72).slice(0,6);
 const results=await Promise.allSettled(selected.map(item=>enrich(item)));
 for(let i=0;i<selected.length;i++){const value=results[i].status==='fulfilled'?results[i].value:null,item=selected[i];if(value?.id===item.id&&value?.type===item.type)unique.set(`${item.type}:${item.id}`,value);}
 return [...unique.values()];
}

export function similarity(left, right) {
  left = normalizeTitle(left); right = normalizeTitle(right);
  if (!left || !right) return 0;
  const prev = Array.from({ length: right.length + 1 }, (_, i) => i);
  for (let i = 1; i <= left.length; i++) {
    let diagonal = prev[0]; prev[0] = i;
    for (let j = 1; j <= right.length; j++) {
      const old = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diagonal + (left[i - 1] === right[j - 1] ? 0 : 1));
      diagonal = old;
    }
  }
  return 1 - prev[right.length] / Math.max(left.length, right.length);
}

export function coverInput(result) {
  const lines = [...new Set((result.lines || []).filter(value => typeof value === 'string' && value.trim()).map(value => value.trim()))];
  const phrases = (result.phrases || []).filter(value => typeof value === 'string' && value.trim().length <= 150);
  let query = [result.title, ...phrases, lines[0]].find(value => typeof value === 'string' && value.trim().length >= 2 && value.trim().length <= 150)?.trim() || '';
  if(meaningful(query).length<2){const complete=phrases.find(phrase=>meaningful(phrase).length>=2&&normalizeTitle(phrase).includes(normalizeTitle(query)));if(complete)query=complete.trim();}
  const reading=geometricCoverReading(result.regions);if(reading?.title)query=reading.title;
  return { query, reading, lines: [...new Set([query, ...lines, ...phrases, ...String(result.fullText || '').split('\n')])].filter(Boolean).slice(0, 24) };
}

export function coverSearchPhrases(lines){
 const unique=[...new Set(lines.filter(value=>typeof value==='string').map(value=>value.trim()).filter(value=>value.length>=3&&value.length<=150))];
 const repair=text=>text.replace(/([\p{L}]{3,}\s+)A0(?=\s+[\p{L}]{3,})/giu,'$1AO').replace(/\b0\b/g,'O').replace(/\b([AIO])\s+([A-Z]{2,5})\b/g,'$1$2');
 const variants=[];
 for(const line of unique){const fixed=repair(line);if(fixed!==line)variants.push(fixed);}
 // A subtitle on a separate line can survive even when the main title is damaged.
 const words=repair(unique[0]||'').split(/\s+/);
 if(words.length>=4&&words.length<=14)variants.push(words.slice(1).join(' '));
 return [...new Set(variants)].filter(value=>value.length>=4).slice(0,3);
}

export function coverQueries(lines) {
  const usable = [...new Set(lines.filter(value => typeof value === 'string').map(value => value.trim()).filter(value => value.length >= 3 && value.length <= 150))];
  const primary = usable[0] || '';
  const anchor = usable.find(value => value.split(/\s+/).length === 1 && normalizeTitle(value).length >= 5) || primary;
  const compact = normalizeTitle(anchor);
  const repairs=coverSearchPhrases(usable);
  const queries = repairs.slice().reverse().map(value=>'"'+value.replaceAll('"','')+'" film');
  // Search the complete assembled phrase as well as independent OCR fragments.
  if (primary.split(/\s+/).length > 1) queries.push(primary.replace(/[^\p{L}\p{N} ]/gu, ' ') + ' film');
  queries.push(`intitle:${compact || primary}~2`);
  if (compact.length >= 6) for (let offset = 0; offset <= Math.min(2, compact.length - 5); offset++) {
    queries.push(`intitle:${compact.slice(offset, offset + 5)}* hastemplate:Infobox_film`);
  }
  const supporting = [...new Set(usable.join(' ').match(/[\p{L}]{3,}/gu) || [])]
    .filter(word => similarity(word, anchor) < .65 && !/^(the|and|for|with|from|film|coming|march|produced|directed|presents)$/i.test(word)).slice(0, 6);
  if (compact.length >= 5 && supporting.length) queries.unshift(`intitle:${compact.slice(0,5)}* (${supporting.map(word => `intitle:${word.slice(0,5)}*`).join(' OR ')}) hastemplate:Infobox_film`);
  return [...new Set(queries)].slice(0, 6);
}

async function json(fetcher, base, params) {
  const url = new URL(base);
  url.search = new URLSearchParams({ format: 'json', origin: '*', ...params });
  const response = await fetcher(url.toString(), { signal: AbortSignal.timeout(12000), headers: { Accept: 'application/json' } });
  if (!response.ok) throw Error('Não consegui consultar o catálogo. Confira a internet e tente novamente.');
  const value = await response.json();
  if (value.error) throw Error('O catálogo está indisponível no momento. Tente novamente.');
  return value;
}

// Recover short supporting words even when OCR joins words or misreads a letter.
// Require two distinct clues outside the primary word to avoid one-word matches.
function supportingClues(labels, lines) {
  const context = normalizeTitle(lines.slice(1).join(' ')).slice(0, 1800);
  const primary = lines[0] || '';
  if (!context || lines.length < 2) return 0;
  const common = new Set(['the', 'and', 'for', 'with', 'from', 'you', 'are', 'its', 'that', 'this', 'her', 'his']);
  const tokens = labels.flatMap(label => label.toLowerCase().replace(/['’]/g, '').match(/[a-z]+/g) || []);
  const words = [...new Set([...tokens, ...tokens.slice(1).map((word, i) => tokens[i] + word)])]
    .filter(word => word.length >= 3 && !common.has(word) && similarity(word, primary) < .7);
  let hits = 0;
  for (const word of words) {
    let match = context.includes(word);
    if (!match && word.length >= 4) for (let i = 0; i <= context.length - word.length; i++) {
      let differences = 0;
      const allowed = Math.floor(word.length * .22);
      for (let j = 0; j < word.length; j++) {
        if (word[j] !== context[i + j] && ++differences > allowed) break;
      }
      if (differences <= allowed) { match = true; break; }
    }
    if (match) hits++;
  }
  return hits >= 2 ? Math.min(.24, hits * .12) : 0;
}

export function scoreCover(item, lines, extract = '') {
  const labels = [item.name, item.originalName, ...(item.aliases || []), item.localWikiTitle, item.wikiTitle?.replace(/\([^)]*\)/g, '')].filter(Boolean);
  const primary = lines[0] || '';
  const titleScore = Math.max(0, ...labels.map(label => similarity(primary, label)));
  const secondaryTitle = Math.max(0, ...lines.slice(1, 10).flatMap(line => labels.map(label => similarity(line, label) * (normalizeTitle(line).length > normalizeTitle(primary).length + 6 ? .98 : .9))));
  const words = labels.flatMap(label => label.replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/)).filter(word => normalizeTitle(word).length >= 5);
  const fragment = normalizeTitle(primary).length >= 5 && primary.trim().split(/\s+/).length === 1 ? Math.max(0, ...words.map(word => similarity(primary, word))) * .65 : 0;
  const labelClues = lines.slice(1).filter(line => { const part = normalizeTitle(line); return part.length >= 4 && part.length <= 60 && labels.some(label => normalizeTitle(label).includes(part)); }).length;
  const labelBonus = Math.max(labelClues >= 2 ? Math.min(.24, labelClues * .08) : 0, supportingClues(labels, lines));
  const description = normalizeTitle(extract + ' ' + item.description);
  const clues = lines.slice(1).filter(line => line.split(/\s+/).length >= 2 && normalizeTitle(line).length >= 7);
  const hits = clues.filter(line => description.includes(normalizeTitle(line))).length;
  // Two cast-name clues can rescue a badly read title, without claiming certainty.
  const primaryWords=primary.match(/[\p{L}\p{N}]+/gu)||[],anchorWord=primaryWords.find(word=>normalizeTitle(word).length>=5);
  const anchorMatch=primaryWords.length>=3&&anchorWord&&labels.some(label=>(label.match(/[\p{L}\p{N}]+/gu)||[]).some(word=>similarity(anchorWord,word)>=.6));
  return Math.min(1, Math.max(titleScore * .85, secondaryTitle * .85, fragment) + Math.min(hits, 3) * .12 + labelBonus + (anchorMatch ? .12 : 0));
}

// onStage(stageId) é opcional e só é chamado quando a etapa acontece:
// 'lendo-texto' ao interpretar as linhas do OCR, 'buscando-candidatos'
// antes da primeira consulta ao catálogo e 'comparando-capas' quando os
// candidatos são pontuados contra as pistas da capa. Resultado vindo do
// cache não emite etapa nenhuma (nada aconteceu) e texto insuficiente
// também não. A comparação visual no aparelho continua a última etapa.
export async function identifyCover(lines, fetcher = fetch,{enrich=noEnrichment,onStage}={}) {
  lines = [...new Set(lines.filter(value => typeof value === 'string').map(value => value.trim()).filter(Boolean))].slice(0, 24);
  const primary = (lines[0] || '').slice(0, 150);
  if (primary.length < 2) return [];
  const key = lines.join('\n').toLowerCase();
  if (fetcher === fetch && enrich===noEnrichment && cache.get(key)?.until > Date.now()) return structuredClone(cache.get(key).items);
  const emitStage=stageEmitter(onStage);
  emitStage('lendo-texto');
  emitStage('buscando-candidatos');
  let exact = [];
  try { exact = await searchPublicTitles(primary, fetcher); } catch { /* The independent wiki search can still succeed. */ }
  if (lines.length === 1 && primary.trim().split(/\s+/).length > 1 && exact.some(item => Math.max(similarity(primary, item.name), similarity(primary, item.originalName)) > .93)){emitStage('comparando-capas');return exact.map(item=>({...item,matchScore:scoreCover(item,lines)})).filter(item=>item.matchScore>=.72&&!contradictsCover(item,lines));}
  const variants=coverSearchPhrases(lines);
  const anchor=lines.find(line=>meaningful(line).length===1&&titleWords(line).length===1)||meaningful(primary)[0];
  if(meaningful(primary).length>=2&&anchor&&anchor.length>=5&&!variants.includes(anchor))variants.push(anchor);
  if(variants.length&&!exact.some(item=>scoreCover(item,lines)>.82)){
    const replies=await Promise.allSettled(variants.flatMap(query=>['movie','series'].map(async type=>
      (await searchCinemetaCatalog(query,type,fetcher)).map(meta=>({id:meta.imdb_id||meta.id,type,name:meta.name||'',originalName:meta.name||'',year:String(meta.releaseInfo||'').slice(0,4),poster:trustedArtwork(meta.poster),description:meta.description||'',source:'Cinemeta'}))
    )));
    for(const reply of replies)if(reply.status==='fulfilled')exact.push(...reply.value);
  }
  const constraint=coverTitlePhrase(lines);
  if(constraint&&!exact.some(item=>phraseAgreement(item,constraint)>=.72))exact.push(...await localizedCoverEvidence(constraint,fetcher));
  const queries = coverQueries(lines);
  const wikiSearch = () => Promise.allSettled(queries.map(query => json(fetcher, 'https://en.wikipedia.org/w/api.php', {
    action: 'query', generator: 'search', gsrsearch: query, gsrnamespace: '0', gsrlimit: '50',
    prop: 'pageprops|pageimages|extracts', exlimit: 'max', pilimit: '50', piprop: 'thumbnail', pithumbsize: '500', pilicense: 'any',
    exintro: '1', explaintext: '1', exchars: '1800'
  })));
  const suggestionsFrom = async replies => {
  const successful = replies.filter(reply => reply.status === 'fulfilled');
  if (!successful.length && !exact.length) throw Error('Não consegui identificar o título online. Confira a internet e tente novamente.');
  const pages = new Map();
  for (const reply of successful) for (const page of Object.values(reply.value.query?.pages || {})) {
    const id = page.pageprops?.wikibase_item;
    if (/^Q\d+$/.test(id || '') && !pages.has(id)) pages.set(id, page);
  }
  const suggestions = [];
  if (pages.size) {
    emitStage('comparando-capas');
    const relevant = [...pages.entries()].map(([id, page]) => ({ id, page,
      score: scoreCover({ name: page.title.replace(/\([^)]*\)/g, '') }, lines, page.extract || '')
    })).sort((a, b) => b.score - a.score).slice(0, 40).map(({ id, page }) => [id, page]);
    let data;try { data = await json(fetcher, 'https://www.wikidata.org/w/api.php', { action: 'wbgetentities', ids: relevant.map(([id]) => id).join('|'), props: 'claims|labels|descriptions|sitelinks', languages: 'pt|en', sitefilter: 'enwiki' }); } catch(error) { if(!exact.length)throw error;data={entities:{}}; }
    for (const [id, page] of relevant) {
      const item = titleFromEntity(data.entities?.[id] || {});
      if (!item) continue;
      const score = scoreCover(item, lines, page.extract || '');
      if (score < .40) continue;
      const poster = page.thumbnail?.source;
      if (typeof poster === 'string' && poster.startsWith('https://upload.wikimedia.org/')) item.poster = poster;
      if (page.extract) item.description = page.extract.slice(0, 1800);
      const partialTitle = normalizeTitle(item.originalName).length > normalizeTitle(primary).length + 6 && item.originalName.split(/\s+/).some(word => similarity(primary, word) > .7);
      suggestions.push({ ...item, matchScore: score, suggested: true, partialTitle });
    }
  }
  return suggestions;
  };
  const rankItems = async suggestions => {
    if (exact.length || suggestions.length) emitStage('comparando-capas');
    const merged = new Map();
    const enriched=await enrichCoverPool([...exact,...suggestions],coverTitlePhrase(lines),enrich,item=>scoreCover(item,lines));
    for (const item of enriched.map(item=>({...item,matchScore:scoreCover(item,lines)}))) {
      if (!merged.has(item.id) || merged.get(item.id).matchScore < item.matchScore) merged.set(item.id, item);
    }
    return [...merged.values()].filter(item=>item.matchScore>=.4&&!contradictsCover(item,lines)).sort((a, b) => b.matchScore - a.matchScore).slice(0, 8);
  };
  let items = await rankItems(await suggestionsFrom(await wikiSearch()));
  if (!items.length) {
    // Often only one catalog query can find the film (the others legitimately
    // answer empty); if that one fails or answers empty transiently, the
    // result is incomplete evidence, not proof of no match. One fresh pass
    // before giving up — a wrong ranking never reaches this branch.
    await new Promise(resolve => setTimeout(resolve, 600));
    try { const retryExact = await searchPublicTitles(primary, fetcher); if (retryExact.length) exact = retryExact; } catch { /* The wiki pass below can still succeed. */ }
    const replies = await wikiSearch();
    if (replies.some(reply => reply.status === 'fulfilled') || exact.length) items = await rankItems(await suggestionsFrom(replies));
  }
  if (items.some(item => item.partialTitle)) for (const item of items) item.ambiguousTitle = true;
  if (cache.size > 80) cache.clear();
  // Never cache an empty result: a transient catalog failure would otherwise
  // poison retries for five minutes.
  if (items.length && fetcher === fetch && enrich===noEnrichment) cache.set(key, { items: structuredClone(items), until: Date.now() + 300000 });
  return items;
}

export async function searchTolerantTitles(query,{search=searchPublicTitles,identify=identifyCover,onStage}={}) {
  stageEmitter(onStage)('buscando-candidatos');
  const exact = await search(query);
  const key = normalizeTitle(query);
  if (exact.some(item => [item.name, item.originalName, item.localWikiTitle, ...(item.aliases || [])].filter(Boolean).some(label => normalizeTitle(label).includes(key) || similarity(query, label) > .85))) return exact;
  try{const recovered=await identify([query],undefined,{onStage});return recovered.length?recovered:exact;}catch(error){if(exact.length)return exact;throw error;}
}

// Busca única: um só ponto de entrada para os campos de busca (header e
// Capturar), com limpar. Guarda só a busca atual — sem recentes, por
// privacidade — e clear() apaga esse estado e o cache de identificação.
// Não apaga o cache interno de search-public.js (outro módulo, 5 min).
export function createTitleSearch({search=searchPublicTitles,identify=identifyCover}={}){
 let current=null;
 return {
  async search(query,{onStage}={}){
   const results=await searchTolerantTitles(query,{search,identify,onStage});
   current={query:String(query),results};
   return results;
  },
  current:()=>current?{query:current.query,results:[...current.results]}:null,
  clear(){current=null;cache.clear();},
 };
}


// onStage opcional, mesma regra do identifyCover: 'lendo-texto' ao
// interpretar a leitura da capa, 'buscando-candidatos' antes de consultar
// o catálogo e 'comparando-capas' ao conferir os candidatos contra a capa.
export async function verifyCameraTitles(hints,lines=[],{search=searchPublicTitles,localized=search===searchPublicTitles?localizedCoverEvidence:async()=>[],enrich=noEnrichment,reading=null,onStage}={}){
 const emitStage=stageEmitter(onStage);
 const selected=prepareCoverReading(hints,lines,reading);
 const suggestions=selected.titles.filter(x=>typeof x.title==='string').slice(0,3);
 const evidence=selected.evidence.filter(x=>typeof x==='string'&&x.trim());
 if(evidence.length||suggestions.length)emitStage('lendo-texto');
 const constraint=coverTitlePhrase(evidence),queries=[...new Set([constraint,meaningful(constraint)[0],...suggestions.flatMap(hint=>[hint.title,hint.originalTitle])].filter(x=>typeof x==='string'&&x.trim().length>=2&&x.length<=150))].slice(0,6);
 if(queries.length)emitStage('buscando-candidatos');
 const replies=await Promise.allSettled(queries.map(query=>search(query)));
 const rawPool=replies.flatMap(reply=>reply.status==='fulfilled'?reply.value:[]);
 if(rawPool.length)emitStage('comparando-capas');
 const hintRank=item=>Math.max(0,...suggestions.flatMap(hint=>[hint.title,hint.originalTitle].filter(Boolean).map(phrase=>phraseAgreement(item,phrase))));
 const pool=await enrichCoverPool(rawPool,constraint,enrich,hintRank);
 const verified=[];
 for(const item of pool){
  if(!/^tt\d{5,12}$/.test(item?.id||'')||!['movie','series'].includes(item.type)||constraint&&phraseAgreement(item,constraint)<.72)continue;
  if(/^\d{1,4}$/.test(constraint)&&suggestions.some(hint=>/^\d{4}$/.test(hint.year||''))&&!suggestions.some(hint=>String(hint.year)===String(item.year)))continue;
  if(!constraint&&evidence.length&&!evidence.some(phrase=>phraseAgreement(item,phrase)>=.72))continue;
  const matching=suggestions.filter(hint=>(!['movie','series'].includes(hint.type)||hint.type===item.type)&&(!hint.year||!item.year||String(item.year)===String(hint.year)));
  const agreement=Math.max(constraint?phraseAgreement(item,constraint):0,...matching.flatMap(hint=>[hint.title,hint.originalTitle].filter(Boolean).map(phrase=>phraseAgreement(item,phrase))));
  if(agreement<.72||hints?.uncertain===true&&!constraint)continue;
  verified.push({...item,matchScore:agreement,suggested:true,aiAssisted:true});
 }
 if(constraint&&!verified.length){const recovered=await enrichCoverPool(await localized(constraint),constraint,enrich,hintRank);if(recovered.length)emitStage('comparando-capas');for(const item of recovered.filter(item=>phraseAgreement(item,constraint)>=.72&&(suggestions.some(hint=>!['movie','series'].includes(hint.type))||!suggestions.length||suggestions.some(hint=>hint.type===item.type))))verified.push({...item,matchScore:phraseAgreement(item,constraint),suggested:true,aiAssisted:true});}
 const unique=new Map();for(const item of verified)if(!unique.has(item.id)||unique.get(item.id).matchScore<item.matchScore)unique.set(item.id,item);
 return [...unique.values()].sort((a,b)=>b.matchScore-a.matchScore).slice(0,8);
}

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coverInput, coverQueries, identifyCover, normalizeTitle, scoreCover, similarity } from '../web/identify-cover.js';

const claim = value => ({ mainsnak: { datavalue: { value } } });
const film = { id: 'Q123', labels: { en: { value: 'U.S. Marshals' } }, descriptions: { en: { value: '1998 American film' } }, claims: { P345: [claim('tt0120873')], P31: [claim({ id: 'Q11424' })], P577: [claim({ time: '+1998-03-06T00:00:00Z' })] }, sitelinks: { enwiki: { title: 'U.S. Marshals (film)' } } };

test('punctuation and OCR substitutions are scored without title-specific substitutions', () => {
  assert.equal(normalizeTitle('U.S. Marshals'), 'usmarshals');
  assert.ok(similarity('LSMARSHAIG', 'U.S. Marshals') > similarity('LSMARSHAIG', 'Small Soldiers'));
  assert.ok(coverQueries(['LSMARSHAIG']).includes('intitle:marsh* hastemplate:Infobox_film'));
  assert.ok(coverQueries(['STRANGERTHlNGS']).some(query => query.includes('stran')));
});

test('cast-name evidence improves a possible match without automatically confirming it', () => {
  const item = { name: 'U.S. Marshals', originalName: 'U.S. Marshals', wikiTitle: 'U.S. Marshals (film)' };
  const plain = scoreCover(item, ['LSMARSHAIG']);
  const clues = scoreCover(item, ['LSMARSHAIG', 'TOMMY LEE JONES', 'WESLEY SNIPES'], 'Starring Tommy Lee Jones and Wesley Snipes.');
  assert.ok(clues > plain);
});

test('the reported garbled title recovers the film from a general catalog query', async () => {
  const queries = [];
  const fetcher = async raw => {
    const url = new URL(raw);
    let result;
    if (url.searchParams.get('action') === 'wbsearchentities') result = { search: [] };
    else if (url.searchParams.get('action') === 'wbgetentities') result = { entities: { Q123: film } };
    else {
      queries.push(url.searchParams.get('gsrsearch'));
      result = url.searchParams.get('gsrsearch').includes('marsh*') ? { query: { pages: { 1: { title: 'U.S. Marshals (film)', pageprops: { wikibase_item: 'Q123' }, extract: 'Starring Tommy Lee Jones and Wesley Snipes.', thumbnail: { source: 'https://upload.wikimedia.org/wikipedia/en/poster.jpg' } } } } } : { query: { pages: {} } };
    }
    return { ok: true, json: async () => result };
  };
  const result = await identifyCover(['LSMARSHAIG'], fetcher);
  assert.equal(result[0].id, 'tt0120873');
  assert.equal(result[0].year, '1998');
  assert.equal(result[0].suggested, true);
  assert.ok(queries.filter(query => query?.includes('intitle:')).length <= 6);
});

test('failed searches do not invent an identification', async () => {
  const result = await identifyCover(['NOTAREALFILMXYZ'], async () => ({ ok: true, json: async () => ({ search: [], query: { pages: {} } }) }));
  assert.deepEqual(result, []);
});

test('a network failure remains an error rather than a fabricated match', async () => {
  await assert.rejects(identifyCover(['LSMARSHAIG'], async () => { throw Error('offline'); }), /internet/);
});

test('a multi-line title outranks an unrelated movie with the same last word', () => {
  const lines = ['Margahet.', "Are You There God? It's Me, Margahet.", 'Are You', 'There God?', "It's Me,"];
  const correct = { name: "Are You There God? It's Me, Margaret.", originalName: "Are You There God? It's Me, Margaret." };
  const other = { name: 'Margaret', originalName: 'Margaret' };
  assert.ok(scoreCover(correct, lines) > scoreCover(other, lines));
  assert.ok(scoreCover(correct, ['Margahet.']) >= .4, 'The full title must remain a candidate even if only its last word is readable.');
});

test('real Android OCR fragments distinguish a long title from a different film sharing its last word', () => {
  const lines = ['Margaiet.', 'AeloGod Jhere Tts Me, Margaiet.', 'AeloGod Margaiet.', 'Jhere Tts Me,', 'AeloGod', 'Tts Me,', 'Jhere'];
  const correct = { name: "Are You There God? It's Me, Margaret." };
  assert.ok(scoreCover(correct, lines) > scoreCover({ name: 'Margaret' }, lines));
  assert.ok(scoreCover(correct, lines) > scoreCover({ name: 'The Master and Margaret' }, lines));
});

test('the new phone OCR searches the assembled phrase and distinguishes the full film title', () => {
  const input = coverInput({ title: 'Jheye God9 ItsMe, Margatet.', lines: ['Margatet.', 'Jheye God9', 'ItsMe,'], phrases: ['Jheye God9 ItsMe, Margatet.'] });
  assert.equal(input.query, 'Jheye God9 ItsMe, Margatet.');
  assert.ok(coverQueries(input.lines).some(query => query.includes('Jheye God9 ItsMe')));
  assert.ok(scoreCover({ name: "Are You There God? It's Me, Margaret." }, input.lines) > scoreCover({ name: 'Margaret' }, input.lines));
});


test('broken spacing in the reported Hiroshima screenshot recovers the full catalog title even when Wikidata is limited',async()=>{
 const {coverSearchPhrases}=await import('../web/identify-cover.js');const lines=['HROSHIN 0 UT OF THE A SHES','HROSHIN','0 UT OF THE A SHES'];assert.ok(coverSearchPhrases(lines).includes('OUT OF THE ASHES'));
 const fetcher=async raw=>{const url=new URL(raw);if(url.searchParams.get('action')==='wbgetentities')return {ok:false};if(url.host==='v3-cinemeta.strem.io')return {ok:true,json:async()=>({metas:decodeURIComponent(url.pathname).includes('OUT OF THE ASHES')&&url.pathname.includes('/movie/')?[{id:'tt0099772',name:'Hiroshima: Out of the Ashes',releaseInfo:'1990'}]:[]})};if(url.searchParams.get('action')==='wbsearchentities')return {ok:true,json:async()=>({search:[]})};return {ok:true,json:async()=>({query:{pages:{1:{title:'Hiroshima: Out of the Ashes',pageprops:{wikibase_item:'Q123'},extract:'A 1990 film.'}}}})};};
 const rows=await identifyCover(lines,fetcher);assert.equal(rows[0].id,'tt0099772');assert.equal(rows[0].year,'1990');
});
test('Gemini camera hints are search inputs; only real catalog IDs can become cards',async()=>{
 const {verifyCameraTitles}=await import('../web/identify-cover.js');const rows=await verifyCameraTitles({titles:[{title:'Hiroshima: Out of the Ashes',year:'1990',type:'movie',id:'tt-invented'}]},[],{search:async()=>[{id:'tt0099772',type:'movie',name:'Hiroshima: Out of the Ashes',year:'1990'},{id:'invented',type:'movie',name:'Hiroshima: Out of the Ashes'},{id:'tt9999999',type:'series',name:'Hiroshima: Out of the Ashes'}]});assert.equal(rows.length,1);assert.equal(rows[0].id,'tt0099772');
});

test('camera rejects thematic Auschwitz films despite valid IDs and AI title hints',async()=>{
 const {verifyCameraTitles}=await import('../web/identify-cover.js');
 const wrong=[{id:'tt8774388',type:'movie',name:'The Angel of Auschwitz',year:'2019'},{id:'tt8123728',type:'movie',name:'The Guard of Auschwitz',year:'2018'}];
 const hints={titles:wrong.map(x=>({title:x.name,year:x.year,type:x.type})),visibleText:['O PROTOCOLO DE AUSCHWITZ'],uncertain:false};
 assert.deepEqual(await verifyCameraTitles(hints,['Auschwitz'],{search:async()=>wrong}),[]);
});
test('camera searches complete visible title even if Gemini guesses different films',async()=>{
 const {verifyCameraTitles}=await import('../web/identify-cover.js');const calls=[];
 const film={id:'tt9415108',type:'movie',name:'The Auschwitz Report',year:'2021',aliases:['O Protocolo de Auschwitz']};
 const rows=await verifyCameraTitles({titles:[{title:'The Angel of Auschwitz',type:'movie'}],visibleText:['O PROTOCOLO DE','AUSCHWITZ'],uncertain:true},['Auschwitz'],{search:async query=>{calls.push(query);return [film,{id:'tt8774388',type:'movie',name:'The Angel of Auschwitz'}];}});
 assert.equal(rows[0].id,film.id);assert.equal(rows.length,1);assert.ok(calls.some(query=>/PROTOCOLO DE.*AUSCHWITZ/i.test(query)));
});
test('regional catalog clue requires a unique full phrase and corroborating distinctive word',async()=>{
 const {localizedCoverEvidence}=await import('../web/identify-cover.js');const item={id:'tt9415108',name:'The Auschwitz Report',releaseInfo:'2021'};
 const fetcher=async url=>({ok:true,json:async()=>({metas:decodeURIComponent(url).includes('search=protocolo')?[item]:[]})});
 const rows=await localizedCoverEvidence('O Protocolo de Auschwitz',fetcher);assert.equal(rows[0].id,item.id);assert.ok(!rows[0].aliases.includes('O Protocolo de Auschwitz'),'Search terms must never become title aliases');
 assert.deepEqual(await localizedCoverEvidence('O Protocolo de Auschwitz',async()=>({ok:true,json:async()=>({metas:[item,{id:'tt8774388',name:'The Angel of Auschwitz'}]})})),[]);
 assert.deepEqual(await localizedCoverEvidence('Auschwitz',fetcher),[]);
 assert.deepEqual(await localizedCoverEvidence('O Protocolo de Auschwitz',async url=>({ok:true,json:async()=>({metas:decodeURIComponent(url).includes('search=protocolo de')?[item]:[]})})),[]);
});
test('camera rejects a high title score when a known release year contradicts the hint',async()=>{
 const {verifyCameraTitles}=await import('../web/identify-cover.js');assert.deepEqual(await verifyCameraTitles({titles:[{title:'Auschwitz',year:'2021',type:'movie'}]},[],{search:async()=>[{id:'tt1684714',type:'movie',name:'Auschwitz',year:'2011'}]}),[]);
});
test('cover input retains the complete phrase instead of the largest single word',()=>{
 const input=coverInput({title:'AUSCHWITZ',lines:['AUSCHWITZ','O PROTOCOLO DE'],phrases:['O PROTOCOLO DE AUSCHWITZ']});assert.equal(input.query,'O PROTOCOLO DE AUSCHWITZ');
});

test('a single shared visible word cannot corroborate a different multi-word AI title',async()=>{
 const {verifyCameraTitles}=await import('../web/identify-cover.js');
 assert.deepEqual(await verifyCameraTitles({titles:[{title:'The Angel of Auschwitz',type:'movie'}],visibleText:['AUSCHWITZ'],uncertain:false},['AUSCHWITZ'],{search:async()=>[{id:'tt8774388',type:'movie',name:'The Angel of Auschwitz'}]}),[]);
});

test('split OCR title is assembled in a usable order and excludes the standalone Auschwitz film',async()=>{
 const {coverTitlePhrase}=await import('../web/identify-cover.js');assert.equal(coverTitlePhrase(['AUSCHWITZ','O PROTOCOLO DE']),'O PROTOCOLO DE AUSCHWITZ');
 const fetcher=async raw=>{const url=new URL(raw);let metas=[];if(url.host==='v3-cinemeta.strem.io'){const path=decodeURIComponent(url.pathname).toLowerCase();metas=path.includes('search=protocolo')?[{id:'tt9415108',name:'The Auschwitz Report',releaseInfo:'2021'}]:path.includes('search=auschwitz')?[{id:'tt1684714',name:'Auschwitz',releaseInfo:'2011'}]:[];}return {ok:true,json:async()=>({metas,search:[],query:{pages:{}}})};};
 const rows=await identifyCover(['AUSCHWITZ','O PROTOCOLO DE'],fetcher,{enrich:async item=>item.id==='tt9415108'?{...item,aliases:['O Protocolo de Auschwitz']}:item});assert.equal(rows.length,1);assert.equal(rows[0].id,'tt9415108');
});

test('garbled multi-line OCR retains a full-title match supported by multiple distinct words',async()=>{
 const {verifyCameraTitles}=await import('../web/identify-cover.js');const correct={id:'tt9185206',type:'movie',name:"Are You There God? It's Me, Margaret.",year:'2023'};
 const rows=await verifyCameraTitles({titles:[{title:correct.name,type:'movie',year:'2023'}],visibleText:[],uncertain:false},['Jheye God9 ItsMe, Margatet.','Margatet.','Jheye God9','ItsMe,'],{search:async()=>[correct,{id:'tt0466893',type:'movie',name:'Margaret'}]});assert.equal(rows.length,1);assert.equal(rows[0].id,correct.id);
});

test('cast names are supporting clues and cannot become a conflicting synthetic title',async()=>{
 const fetcher=async raw=>{const url=new URL(raw);let data={};if(url.host==='v3-cinemeta.strem.io')data={metas:[]};else if(url.searchParams.get('action')==='wbsearchentities')data={search:[]};else if(url.searchParams.get('action')==='wbgetentities')data={entities:{Q123:film}};else data={query:{pages:{1:{title:'U.S. Marshals (film)',pageprops:{wikibase_item:'Q123'},extract:'Starring Tommy Lee Jones and Wesley Snipes.'}}}};return {ok:true,json:async()=>data};};
 const rows=await identifyCover(['LSMARSHAIG','TOMMY LEE JONES','WESLEY SNIPES','ROBERT DOWNEY JR.'],fetcher);assert.equal(rows[0]?.id,'tt0120873');
});

test('AI cannot override readable cover text with a completely unrelated exact catalog title',async()=>{
 const {verifyCameraTitles}=await import('../web/identify-cover.js');assert.deepEqual(await verifyCameraTitles({titles:[{title:'Top Gun',type:'movie'}],visibleText:['O PROTOCOLO DE AUSCHWITZ'],uncertain:false},[],{search:async()=>[{id:'tt0092099',type:'movie',name:'Top Gun'}]}),[]);
});

test('manual regional-title search preserves catalog results when strict cover matching finds no proof',async()=>{
 const {searchTolerantTitles}=await import('../web/identify-cover.js');const rows=[{id:'tt7713068',type:'movie',name:'Birds of Prey',year:'2020'}];
 assert.deepEqual(await searchTolerantTitles('Aves de Rapina',{search:async()=>rows,identify:async()=>[]}),rows);
 assert.deepEqual(await searchTolerantTitles('Aves de Rapina',{search:async()=>rows,identify:async()=>{throw Error('offline');}}),rows);
});

test('Portuguese Hiroshima subtitle matches the same film through verified native aliases',async()=>{
 const {verifyCameraTitles}=await import('../web/identify-cover.js');
 const movie={id:'tt0099772',type:'movie',name:'Hiroshima: Out of the Ashes',year:'1990'},other={id:'tt0475296',type:'movie',name:'Hiroshima',year:'2005'};
 const aliases=['Hiroshima - A Guerra da Sobrevivência',movie.name];let queried=[];
 const rows=await verifyCameraTitles({titles:[{title:'Hiroshima - A Guerra da Sobrevivência',originalTitle:movie.name,year:'1990',type:'movie'}],visibleText:['HIROSHIMA','A GUERRA DA SOBREVIVENCIA'],uncertain:false},['HIROSHIMA A GUERRA DA SOBREVIVENCIA'],{search:async()=>[movie,other],enrich:async item=>{queried.push(item.id);return item.id===movie.id?{...item,aliases}:item;}});
 assert.equal(rows.length,1);assert.equal(rows[0].id,movie.id);assert.ok(queried.includes(movie.id));
});
test('alias enrichment cannot replace a candidate with another IMDb ID or validate unrelated themes',async()=>{
 const {verifyCameraTitles}=await import('../web/identify-cover.js');const wrong={id:'tt8774388',type:'movie',name:'The Angel of Auschwitz',year:'2019'};
 assert.deepEqual(await verifyCameraTitles({titles:[{title:wrong.name,type:'movie'}],visibleText:['O PROTOCOLO DE AUSCHWITZ'],uncertain:false},[],{search:async()=>[wrong],enrich:async()=>({id:'tt9415108',type:'movie',name:'O Protocolo de Auschwitz'})}),[]);
});
test('local OCR uses regional names after catalog retrieval without weakening the full-title filter',async()=>{
 const movie={id:'tt0099772',name:'Hiroshima: Out of the Ashes',releaseInfo:'1990'},other={id:'tt0475296',name:'Hiroshima',releaseInfo:'2005'};
 const fetcher=async raw=>{const url=new URL(raw);return {ok:true,json:async()=>url.host==='v3-cinemeta.strem.io'?{metas:url.pathname.includes('/movie/')?[movie,other]:[]}:{search:[],query:{pages:{}}}};};
 const rows=await identifyCover(['HIROSHIMA A GUERRA DA SOBREVIVENCIA','HIROSHIMA','A GUERRA DA SOBREVIVENCIA'],fetcher,{enrich:async item=>item.id===movie.id?{...item,aliases:['Hiroshima - A Guerra da Sobrevivência']}:item});assert.equal(rows.length,1);assert.equal(rows[0].id,movie.id);
});

test('regional recognition can retrieve an IMDb candidate from the main title when Gemini omits its original name',async()=>{
 const {verifyCameraTitles}=await import('../web/identify-cover.js');const queries=[],movie={id:'tt0099772',type:'movie',name:'Hiroshima: Out of the Ashes',year:'1990'};
 const rows=await verifyCameraTitles({titles:[{title:'Hiroshima - A Guerra da Sobrevivência',type:'movie'}],visibleText:['HIROSHIMA A GUERRA DA SOBREVIVENCIA'],uncertain:false},[],{search:async query=>{queries.push(query);return query.toLowerCase()==='hiroshima'?[movie]:[];},enrich:async item=>({...item,aliases:['Hiroshima - A Guerra da Sobrevivência']})});
 assert.equal(rows[0]?.id,movie.id);assert.ok(queries.some(query=>query.toLowerCase()==='hiroshima'));
});

test('a transient empty answer from the only productive catalog query is retried, not reported as no match', async () => {
  // Only intitle:marsh* can find U.S. Marshals from LSMARSHAIG; the other
  // queries legitimately answer empty. If that one answers empty or fails
  // transiently, identifyCover must take a fresh pass instead of returning [].
  for (const mode of ['empty', 'failure']) {
    let marshAttempts = 0;
    const fetcher = async raw => {
      const url = new URL(raw);
      let result;
      if (url.searchParams.get('action') === 'wbsearchentities') result = { search: [] };
      else if (url.searchParams.get('action') === 'wbgetentities') result = { entities: { Q123: film } };
      else if (url.searchParams.get('gsrsearch')?.includes('marsh*')) {
        marshAttempts++;
        if (marshAttempts === 1) {
          if (mode === 'failure') throw Error('transient catalog failure');
          result = { query: { pages: {} } };
        } else {
          result = { query: { pages: { 1: { title: 'U.S. Marshals (film)', pageprops: { wikibase_item: 'Q123' }, extract: 'Starring Tommy Lee Jones and Wesley Snipes.' } } } };
        }
      } else result = { query: { pages: {} } };
      return { ok: true, json: async () => result };
    };
    const result = await identifyCover(['LSMARSHAIG'], fetcher);
    assert.equal(result[0]?.id, 'tt0120873', mode);
    assert.equal(marshAttempts, 2, mode);
  }
});

test('an empty identification is never cached against the next retry', async () => {
  const originalFetch = globalThis.fetch;
  let catalogUp = false;
  globalThis.fetch = async raw => {
    const url = new URL(raw);
    let result = { search: [], query: { pages: {} }, metas: [] };
    if (catalogUp && url.searchParams.get('action') === 'wbgetentities') result = { entities: { Q123: film } };
    else if (catalogUp && url.searchParams.get('gsrsearch')?.includes('marsh*')) result = { query: { pages: { 1: { title: 'U.S. Marshals (film)', pageprops: { wikibase_item: 'Q123' }, extract: 'Starring Tommy Lee Jones and Wesley Snipes.' } } } };
    return { ok: true, json: async () => result };
  };
  try {
    assert.deepEqual(await identifyCover(['LSMARSHAIG']), []);
    catalogUp = true;
    const result = await identifyCover(['LSMARSHAIG']);
    assert.equal(result[0]?.id, 'tt0120873');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('etapas do Capturar são um modelo puro, ordenado e com estado para a UI',async()=>{
 const {CAPTURE_STAGES,captureStageStates}=await import('../web/identify-cover.js');
 assert.deepEqual(CAPTURE_STAGES.map(stage=>stage.id),['lendo-texto','buscando-candidatos','comparando-capas']);
 assert.deepEqual(CAPTURE_STAGES.map(stage=>stage.label),['Lendo o texto da capa','Buscando candidatos','Comparando as capas']);
 assert.ok(Object.isFrozen(CAPTURE_STAGES));
 assert.deepEqual(captureStageStates(null).map(stage=>stage.state),['pending','pending','pending']);
 assert.deepEqual(captureStageStates('buscando-candidatos').map(stage=>stage.state),['done','active','pending']);
 assert.deepEqual(captureStageStates('comparando-capas').map(stage=>stage.state),['done','done','active']);
 assert.deepEqual(captureStageStates('inventada').map(stage=>stage.state),['pending','pending','pending']);
});

test('selo Mais provável só com limiar alto e margem sustentada',async()=>{
 const {mostProbable,MOST_PROBABLE_MIN_SCORE,MOST_PROBABLE_MIN_MARGIN}=await import('../web/identify-cover.js');
 assert.equal(MOST_PROBABLE_MIN_SCORE,.72);
 assert.equal(MOST_PROBABLE_MIN_MARGIN,.04);
 const best={id:'tt0000001',type:'movie',matchScore:.8},second={id:'tt0000002',type:'movie',matchScore:.7};
 assert.equal(mostProbable([best,second]),best);
 assert.equal(mostProbable([second,best]),best,'ordena sem depender da lista vir ordenada');
 assert.equal(mostProbable([{...best,matchScore:.72},{...second,matchScore:.68}])?.id,best.id,'limiar e margem exatos sustentam o selo');
 assert.equal(mostProbable([{...best,matchScore:.71},second]),null,'abaixo de 0,72 não há selo');
 assert.equal(mostProbable([{...best,matchScore:.8},{...second,matchScore:.77}]),null,'margem menor que 0,04 não há selo');
 assert.equal(mostProbable([best]),best,'candidato único acima do limiar dispensa margem');
 assert.equal(mostProbable([{...best,partialTitle:true},second]),null);
 assert.equal(mostProbable([{...best,ambiguousTitle:true},second]),null);
 assert.equal(mostProbable([best,{...best}]),best,'duplicata do mesmo título não derruba a margem');
 assert.equal(mostProbable([]),null);
 assert.equal(mostProbable([{id:'tt0000001',type:'movie'}]),null,'sem score não há selo');
 assert.equal(mostProbable(null),null);
 const input=[second,best];mostProbable(input);assert.deepEqual(input,[second,best],'não muta a lista');
});

test('identifyCover emite cada etapa uma vez, só quando ela acontece',async()=>{
 const stages=[];
 const fetcher=async raw=>{const url=new URL(raw);let result;
  if(url.searchParams.get('action')==='wbsearchentities')result={search:[]};
  else if(url.searchParams.get('action')==='wbgetentities')result={entities:{Q123:film}};
  else result=url.searchParams.get('gsrsearch')?.includes('marsh*')?{query:{pages:{1:{title:'U.S. Marshals (film)',pageprops:{wikibase_item:'Q123'},extract:'Starring Tommy Lee Jones and Wesley Snipes.'}}}}:{query:{pages:{}}};
  return {ok:true,json:async()=>result};};
 const result=await identifyCover(['LSMARSHAIG'],fetcher,{onStage:stage=>stages.push(stage)});
 assert.equal(result[0].id,'tt0120873');
 assert.deepEqual(stages,['lendo-texto','buscando-candidatos','comparando-capas']);
 // Callback que explode não derruba a identificação; sem texto, nenhuma etapa.
 const again=await identifyCover(['LSMARSHAIG'],fetcher,{onStage:()=>{throw Error('UI quebrada');}});
 assert.equal(again[0].id,'tt0120873');
 const none=[];assert.deepEqual(await identifyCover(['x'],fetcher,{onStage:stage=>none.push(stage)}),[]);
 assert.deepEqual(none,[]);
});

test('resultado do cache não emite etapa nenhuma, porque nada aconteceu',async()=>{
 const originalFetch=globalThis.fetch;
 globalThis.fetch=async raw=>{const url=new URL(raw);let result={search:[],query:{pages:{}},metas:[]};
  if(url.searchParams.get('action')==='wbgetentities')result={entities:{Q123:film}};
  else if(url.searchParams.get('gsrsearch')?.includes('marsh*'))result={query:{pages:{1:{title:'U.S. Marshals (film)',pageprops:{wikibase_item:'Q123'},extract:'Starring Tommy Lee Jones and Wesley Snipes.'}}}};
  return {ok:true,json:async()=>result};};
 try{
  const first=await identifyCover(['MARSHALSZZ']);
  assert.equal(first[0]?.id,'tt0120873');
  const stages=[];
  const cached=await identifyCover(['MARSHALSZZ'],fetch,{onStage:stage=>stages.push(stage)});
  assert.equal(cached[0]?.id,'tt0120873');
  assert.deepEqual(stages,[]);
 }finally{globalThis.fetch=originalFetch;}
});

test('verifyCameraTitles emite as etapas reais da conferência no catálogo',async()=>{
 const {verifyCameraTitles}=await import('../web/identify-cover.js');
 const stages=[];
 const rows=await verifyCameraTitles({titles:[{title:'Hiroshima: Out of the Ashes',year:'1990',type:'movie'}]},[],{search:async()=>[{id:'tt0099772',type:'movie',name:'Hiroshima: Out of the Ashes',year:'1990'}],onStage:stage=>stages.push(stage)});
 assert.equal(rows[0].id,'tt0099772');
 assert.deepEqual(stages,['lendo-texto','buscando-candidatos','comparando-capas']);
 const empty=[];
 assert.deepEqual(await verifyCameraTitles({titles:[],visibleText:[],uncertain:true},[],{search:async()=>[],onStage:stage=>empty.push(stage)}),[]);
 assert.deepEqual(empty,[],'sem leitura nem candidatos, nenhuma etapa acende');
});

test('busca única guarda só a busca atual, sem recentes, e clear limpa',async()=>{
 const {createTitleSearch,searchTolerantTitles}=await import('../web/identify-cover.js');
 const rows=[{id:'tt7713068',type:'movie',name:'Birds of Prey',year:'2020'}];
 const titleSearch=createTitleSearch({search:async()=>rows,identify:async()=>[]});
 assert.equal(titleSearch.current(),null);
 assert.deepEqual(await titleSearch.search('Aves de Rapina'),rows);
 assert.deepEqual(titleSearch.current(),{query:'Aves de Rapina',results:rows});
 await titleSearch.search('Outra busca');
 assert.equal(titleSearch.current().query,'Outra busca','só a atual: nada de recentes');
 titleSearch.clear();
 assert.equal(titleSearch.current(),null);
 // onStage atravessa a busca tolerante até o fallback de identificação.
 const stages=[];let forwarded=null;
 const recovered=await searchTolerantTitles('Aves de Rapina',{search:async()=>rows,identify:async(lines,fetcher,options)=>{forwarded={lines,fetcher,options};options.onStage('comparando-capas');return rows;},onStage:stage=>stages.push(stage)});
 assert.deepEqual(recovered,rows);
 assert.deepEqual(forwarded.lines,['Aves de Rapina']);
 assert.equal(forwarded.fetcher,undefined);
 assert.deepEqual(stages,['buscando-candidatos','comparando-capas']);
});

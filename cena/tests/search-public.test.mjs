import { test } from 'node:test';
import assert from 'node:assert/strict';
import { searchPublicTitles, titleFromEntity, getTitleDetails } from '../web/search-public.js';
import { createLocalApi } from '../web/local-api.js';

const claim = value => ({ mainsnak: { datavalue: { value } } });
const film = { id: 'Q123', labels: { en: { value: 'Sisu' } }, descriptions: { en: { value: '2022 film directed by Jalmari Helander' } }, claims: { P345: [claim('tt14846026')], P31: [claim({ id: 'Q11424' })], P577: [claim({ time: '+2022-09-09T00:00:00Z' })] }, sitelinks: { enwiki: { title: 'Sisu (film)' } } };

test('SISU is found online and carries its IMDb identifier through the local list', async () => {
  const calls = [];
  const fetcher = async raw => {
    const url = new URL(raw); calls.push(url);
    let result;
    if (url.searchParams.get('action') === 'wbsearchentities') result = { search: [{ id: 'Q123' }, { id: 'Q456' }] };
    else if (url.searchParams.get('action') === 'wbgetentities') result = { entities: { Q123: film, Q456: { ...film, id: 'Q456', claims: { P345: [claim('nm1234567')], P31: [claim({ id: 'Q5' })] } } } };
    else result = { query: { pages: { 1: { title: 'Sisu (film)', thumbnail: { source: 'https://upload.wikimedia.org/wikipedia/en/sisu.jpg' } } } } };
    return { ok: true, json: async () => result };
  };
  const map = new Map();
  const api = createLocalApi({ getItem: key => map.get(key), setItem: (key, value) => map.set(key, value) }, { search: query => searchPublicTitles(query, fetcher) });
  const { items } = await api('/api/search?q=SISU');
  assert.equal(items.length, 1);
  assert.equal(items[0].id, 'tt14846026');
  assert.equal(items[0].year, '2022');
  assert.ok(items[0].poster.startsWith('https://upload.wikimedia.org/'));
  assert.ok(calls.some(url => url.hostname === 'pt.wikipedia.org'));
  assert.ok(calls.some(url => url.hostname === 'v3-cinemeta.strem.io'));
  await api('/api/libraries/local/items', { method: 'PUT', body: JSON.stringify({ ...items[0], status: 'watchlist' }) });
  assert.equal((await api('/api/libraries/local')).items[0].id, 'tt14846026');
  assert.equal((await api('/api/config')).searchMode, 'public');
});

test('online failure is reported instead of looking like no search results', async () => {
  await assert.rejects(searchPublicTitles('Sisu', async () => { throw Error('offline'); }), /internet/);
});

test('optional poster failure does not discard a recognized film', async () => {
  const items = await searchPublicTitles('Sisu', async raw => {
    const url = new URL(raw);
    if (url.hostname === 'en.wikipedia.org') throw Error('thumbnail unavailable');
    return { ok: true, json: async () => url.searchParams.get('action') === 'wbsearchentities' ? { search: [{ id: 'Q123' }] } : { entities: { Q123: film } } };
  });
  assert.equal(items[0].name, 'Sisu');
  assert.equal(items[0].poster, '');
});

test('series are distinguished from films and people are excluded', () => {
  assert.equal(titleFromEntity({ ...film, claims: { ...film.claims, P31: [claim({ id: 'Q5398426' })] } }).type, 'series');
  assert.equal(titleFromEntity({ ...film, claims: { ...film.claims, P31: [claim({ id: 'Q5' })] } }), null);
});

test('regional article discovery recovers a film absent from the Wikidata text search', async () => {
  const entity = { ...film, id:'Q57177410', labels:{pt:{value:'Aves de Rapina: Arlequina e sua Emancipação Fantabulosa'},en:{value:'Birds of Prey'}}, claims:{...film.claims,P345:[claim('tt7713068')],P577:[claim({time:'+2020-01-25T00:00:00Z'})]},sitelinks:{ptwiki:{title:'Aves de Rapina (filme)'},enwiki:{title:'Birds of Prey (2020 film)'}} };
  const result = await searchPublicTitles('AVES DE RAPINA', async raw => {
    const url = new URL(raw);
    let data={};
    if(url.hostname==='pt.wikipedia.org') data={query:{pages:{1:{title:'Aves de Rapina (filme)',index:1,pageprops:{wikibase_item:entity.id},extract:'Um filme de super-heróis lançado em 2020.'}}}};
    else if(url.searchParams.get('action')==='wbsearchentities') data={search:[]};
    else if(url.searchParams.get('action')==='wbgetentities') data={entities:{[entity.id]:entity}};
    return {ok:true,json:async()=>data};
  });
  assert.equal(result[0].id,'tt7713068');
  assert.equal(result[0].year,'2020');
});

test('Cinemeta remains an independent catalog when Wikimedia is unavailable', async () => {
  const items = await searchPublicTitles('Example', async raw => {
    if (!raw.startsWith('https://v3-cinemeta.strem.io/')) throw Error('offline');
    return {ok:true,json:async()=>({metas:[{id:'tt1234567',type:'movie',name:'Example',releaseInfo:'2020',poster:'https://images.metahub.space/poster/small/tt1234567/img'}]})};
  });
  assert.equal(items[0].id,'tt1234567');
  assert.equal(items[0].source,'Cinemeta');
});


test('a name mentioned in an article synopsis never becomes a title alias',async()=>{
 const fetcher=async raw=>{const url=new URL(raw);let data={};if(url.host==='pt.wikipedia.org')data={query:{pages:{1:{title:'Sisu (filme)',pageprops:{wikibase_item:film.id},extract:'Um filme com David Morse no elenco.'}}}};else if(url.searchParams.get('action')==='wbsearchentities')data={search:[]};else if(url.searchParams.get('action')==='wbgetentities')data={entities:{[film.id]:film}};return {ok:true,json:async()=>data};};
 const rows=await searchPublicTitles('David Morse',fetcher);assert.equal(rows[0].id,'tt14846026');assert.ok(!rows[0].aliases.includes('David Morse'));
});

test('details carry the YouTube trailer id from Cinemeta trailerStreams', async () => {
  const meta = { id: 'tt0111161', imdb_id: 'tt0111161', type: 'movie', name: 'The Shawshank Redemption', year: '1994', imdbRating: '9.3',
    trailerStreams: [{ title: 'The Shawshank Redemption', ytId: 'PLl99DlL6b4' }], trailers: [{ source: 'xyXX8LXiNJ4', type: 'Trailer' }] };
  const fetcher = async raw => {
    const url = new URL(raw);
    if (url.hostname === 'v3-cinemeta.strem.io') return { ok: true, json: async () => ({ meta }) };
    return { ok: true, json: async () => ({ query: { pages: {} } }) };
  };
  const details = await getTitleDetails({ id: 'tt0111161', type: 'movie', name: 'The Shawshank Redemption', year: '1994' }, fetcher);
  assert.equal(details.trailerYtId, 'PLl99DlL6b4');
});
test('trailer falls back to the trailers source id and stays empty when the title has no trailer', async () => {
  const metaFor = meta => async raw => {
    const url = new URL(raw);
    if (url.hostname === 'v3-cinemeta.strem.io') return { ok: true, json: async () => ({ meta }) };
    return { ok: true, json: async () => ({ query: { pages: {} } }) };
  };
  const series = { id: 'tt0903747', imdb_id: 'tt0903747', type: 'series', name: 'Breaking Bad', year: '2008', imdbRating: '9.5',
    trailers: [{ source: 'VFkjBy2b50Q', type: 'Trailer' }] };
  const noTrailer = { id: 'tt0111161', imdb_id: 'tt0111161', type: 'movie', name: 'The Shawshank Redemption', year: '1994', imdbRating: '9.3' };
  assert.equal((await getTitleDetails({ id: 'tt0903747', type: 'series', name: 'Breaking Bad', year: '2008' }, metaFor(series))).trailerYtId, 'VFkjBy2b50Q');
  assert.equal((await getTitleDetails({ id: 'tt0111161', type: 'movie', name: 'The Shawshank Redemption', year: '1994' }, metaFor(noTrailer))).trailerYtId, '');
});

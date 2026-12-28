import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {ALBERTA_FLOOR,seedStyle,styleSummary,albertaReason,selectAlbertaPicks,refineWithAlberta} from '../web/alberta-refine.js';

const seed={id:'tt0118571',type:'movie',name:'Air Force One',year:'1997',genres:['Action','Thriller'],directors:['Wolfgang Petersen'],cast:['Harrison Ford','Gary Oldman'],imdbRating:6.5,plot:'The President of the United States faces terrorists who hijack his plane and take hostages aboard Air Force One.'};
const candidate=(n,extra={})=>({id:'tt'+String(2000000+n),type:'movie',name:'Candidato '+n,year:'20'+String(10+n),genres:['Action','Thriller'],directors:['Diretor '+n],cast:['Ator '+n],imdbRating:7+n/10,poster:'https://example.invalid/p'+n+'.jpg',affinity:10-n,plot:'A president of the United States is trapped when terrorists attack the White House and take hostages in scenario number '+n+', forcing a lone agent to fight through the building.',...extra});
const resultWith=(pool,cenaCount=10)=>{const candidates=Array.from({length:pool},(_,i)=>candidate(i+1));return {seed,candidates,items:candidates.slice(0,cenaCount)};};

test('Alberta entende o estilo do filme escolhido',()=>{
 const style=seedStyle(seed);
 assert.ok(style.topics.includes('president'));
 assert.deepEqual(style.genres,['Action','Thriller']);
 assert.equal(style.directors[0],'Wolfgang Petersen');
 assert.equal(style.decade,1990);
 assert.match(styleSummary(style),/Entendi o estilo de Air Force One/);
 assert.match(styleSummary(style),/ação/);
});

test('Alberta entrega pelo menos seis, sem repetir as Sugestões do CENA, com motivos específicos e únicos',async()=>{
 const result=resultWith(30);
 const refined=await refineWithAlberta(result);
 assert.ok(refined.items.length>=ALBERTA_FLOOR,'piso de seis da Alberta');
 assert.equal(refined.floorMet,true);
 assert.equal(refined.reserveUsed,false,'Gemini não é chamado quando a Alberta fecha o piso');
 const cena=new Set(result.items.map(item=>item.id));
 assert.ok(refined.items.every(item=>!cena.has(item.id)),'repetiu título das Sugestões do CENA');
 assert.equal(new Set(refined.items.map(item=>item.id)).size,refined.items.length,'título repetido na lista da Alberta');
 const reasons=refined.items.map(item=>item.recommendationReason);
 assert.equal(new Set(reasons).size,reasons.length,'motivo repetido na lista da Alberta');
 for(const item of refined.items){
  assert.ok(item.recommendationReason.length>=60,'motivo curto/genérico: '+item.recommendationReason);
  assert.match(item.recommendationReason,/Air Force One|presidente|nota IMDb|“/);
  assert.equal(item.refinementSource,'alberta');
 }
});

test('resposta curta do reserva (3) ainda sai com seis, completando sem repetir',async()=>{
 // Bolo fino: só 4 novos fora do CENA; o reserva devolve 3 (a preguiça
 // antiga) e mesmo assim a lista fecha em seis com títulos novos.
 const result=resultWith(14);
 const reserve=async shown=>{
  const taken=new Set(shown.items.map(item=>item.id));
  return [candidate(41),candidate(42),candidate(43)].filter(item=>!taken.has(item.id))
   .map(item=>({...item,recommendationReason:'Motivo específico do reserva para '+item.name+', com presidente e reféns na Casa Branca.'}));
 };
 const refined=await refineWithAlberta(result,{reserve});
 assert.equal(refined.reserveUsed,true);
 assert.ok(refined.items.length>=ALBERTA_FLOOR,'lista curta depois do reserva: '+refined.items.length);
 const cena=new Set(result.items.map(item=>item.id));
 assert.ok(refined.items.every(item=>!cena.has(item.id)));
 assert.equal(new Set(refined.items.map(item=>item.recommendationReason)).size,refined.items.length);
 assert.ok(refined.items.some(item=>item.refinementSource==='gemini-reserva'));
});

test('Gemini é só reserva: falha dele não derruba a lista da Alberta',async()=>{
 const result=resultWith(12);
 const refined=await refineWithAlberta(result,{reserve:async()=>{throw Error('Limite do Gemini atingido.');}});
 assert.equal(refined.reserveUsed,true);
 assert.ok(refined.reserveError);
 assert.ok(refined.items.length>=2);
 const cena=new Set(result.items.map(item=>item.id));
 assert.ok(refined.items.every(item=>!cena.has(item.id)));
});

test('perfil do aparelho: veto sai, não-combina sai, destacar sobe',()=>{
 const result=resultWith(20);
 result.candidates[12]={...result.candidates[12],genres:['Horror']};
 const excluded=new Set(['movie:'+result.candidates[11].id]);
 const {items}=selectAlbertaPicks(result,{excludedKeys:excluded,adjustments:{genres:{horror:{mode:'veto',label:'Horror'}}}});
 assert.ok(!items.some(item=>item.id===result.candidates[11].id),'não-combina entrou');
 assert.ok(!items.some(item=>item.id===result.candidates[12].id),'gênero vetado entrou');
});

test('motivo muda com o sinal mais forte: direção, elenco, tema',()=>{
 const style=seedStyle(seed);
 assert.match(albertaReason(style,candidate(1,{directors:['Wolfgang Petersen']})),/Mesma direção de Air Force One/);
 assert.match(albertaReason(style,candidate(2,{cast:['Harrison Ford']})),/Harrison Ford/);
 assert.match(albertaReason(style,candidate(3)),/Mesmo espírito de Air Force One|presidente/);
});

test('tela do Refinar é da Alberta, com Quero assistir e Gemini só de reserva',async()=>{
 const app=await readFile(new URL('../web/app.js',import.meta.url),'utf8');
 const editorial=await readFile(new URL('../web/editorial.css',import.meta.url),'utf8');
 assert.match(app,/Refinar com a Alberta/);
 assert.match(app,/id="alberta-similar"[^>]*hidden>.*Escolhas da Alberta/s);
 assert.match(app,/curadoria da Alberta/);
 assert.match(app,/refineWithAlberta\(result/);
 assert.match(app,/onlineAI\.configured\(\)\?\(shown,preference\)=>onlineAI\.select\(shown,preference\):null/,'Gemini tem que ser só o reserva opcional');
 assert.ok(!app.includes('Escolhas do Gemini'),'a lista ainda se chama Escolhas do Gemini');
 assert.ok(!app.includes('Refinar com Gemini online'),'o botão ainda é do Gemini');
 assert.match(app,/similarWatchButton\(item\)/,'botão Quero assistir nas listas');
 assert.match(editorial,/#similar-panel \.alberta-similar\{/);
 assert.match(editorial,/alberta-aurora/,'faixa da Alberta animada');
});

test('ficha Assistido tem botão Não assisti que desfaz e volta para Quero assistir',async()=>{
 const app=await readFile(new URL('../web/app.js',import.meta.url),'utf8');
 assert.match(app,/id="unmark-watched"[^>]*>.*Não assisti/);
 assert.match(app,/unmark-watched.*save\(item,'watchlist'.*Assistido desfeito\. Voltou para Quero assistir/s);
 assert.match(app,/setFeedback\(storage,item,''\)/);
 assert.match(app,/removeSuggestionOutcome\(storage,item,'watched'\)/);
});

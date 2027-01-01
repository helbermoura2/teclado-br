import test from 'node:test';
import assert from 'node:assert/strict';
import {bertimbauSimilarity,bertimbauProfilePt,bertimbauScore} from '../web/bertimbau.js';
import {rankSimilar} from '../web/similar.js';

test('BERTimbau destilado separa significado perto de longe em portugues',()=>{
 const perto=bertimbauSimilarity('presidente ação casa branca','acao presidente dos Estados Unidos casa branca');
 const longe=bertimbauSimilarity('presidente ação casa branca','comedia romance amor casal');
 assert.ok(perto>longe+0.2,`perto=${perto} longe=${longe}`);
});

test('perfil em portugues traduz genero e tema da sinopse',()=>{
 const perfil=bertimbauProfilePt({genres:['Action','Sci-Fi'],plot:'An astronaut travels through a galaxy with a robot.'});
 assert.match(perfil,/ficcao cientifica/);
 assert.match(perfil,/astronauta/);
});

test('pedido livre em portugues resgata titulo sem palavra exata na sinopse',()=>{
 const seed={id:'tt0118571',type:'movie',name:'Air Force One',year:'1997',genres:['Action','Thriller'],plot:'The US President must save himself when Air Force One is hijacked by terrorists.'};
 const whiteHouse={id:'tt2334879',type:'movie',name:'White House Down',year:'2013',genres:['Action','Drama','Thriller'],plot:'A police officer tries to protect the President of the United States during an attack on the White House.',imdbRating:6.3};
 const romance={id:'tt0120338',type:'movie',name:'Titanic',year:'1997',genres:['Drama','Romance'],plot:'A young couple falls in love aboard a ship that sinks in the ocean.',imdbRating:7.9};
 const rows=rankSimilar(seed,[romance,whiteHouse],{query:'quero chefe de estado em perigo no palacio do governo',limit:10});
 assert.ok(rows.some(row=>row.id==='tt2334879'),'White House Down deveria entrar pelo significado');
 assert.ok(bertimbauScore(seed,whiteHouse,'chefe de estado palacio governo').query>bertimbauScore(seed,romance,'chefe de estado palacio governo').query);
});

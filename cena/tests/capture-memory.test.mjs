import test from 'node:test';
import assert from 'node:assert/strict';
import {createCaptureMemory,COVER_VETO_KEY,coverVetoSignature,excludeVetoed,isVetoed,recordCoverVeto,removeCoverVeto} from '../web/capture-memory.js';

test('a confirmed full cover title prioritizes only its matching catalog item',()=>{
 const values=new Map();
 const storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)};
 const memory=createCaptureMemory(storage);
 const film={id:'tt0099772',type:'movie'}, namesake={id:'tt0113309',type:'movie'};
 const title='Hiroshima – A Guerra da Sobrevivência';
 assert.equal(memory.remember('Hiroshima',film),false);
 assert.equal(memory.remember(title,film),true);
 const reloaded=createCaptureMemory(storage);
 assert.deepEqual(reloaded.prioritize('HIROSHIMA A GUERRA DA SOBREVIVENCIA',[namesake,film]),[film,namesake]);
 assert.deepEqual(reloaded.prioritize('Hiroshima',[namesake,film]),[namesake,film]);
 assert.deepEqual(reloaded.prioritize(title,[namesake]),[namesake]);
 reloaded.clear();
 assert.equal(memory.size(),0);
 assert.deepEqual(memory.prioritize(title,[namesake,film]),[namesake,film]);
});


const vetoStorage=()=>{const values=new Map();return{values,getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)};};

test('o veto do Errado persiste por capa+título e exclui o candidato dos resultados futuros da mesma capa',()=>{
 const storage=vetoStorage();
 const wrong={id:'tt8774388',type:'movie'},wanted={id:'tt9415108',type:'movie'};
 const cover='O Protocolo de Auschwitz';
 assert.equal(isVetoed(storage,cover,wrong),false);
 assert.equal(recordCoverVeto(storage,cover,wrong),true);
 assert.ok(storage.values.has('cena.cover-veto.v1'));
 assert.equal(COVER_VETO_KEY,'cena.cover-veto.v1');
 const reloaded=createCaptureMemory(storage);
 assert.equal(reloaded.isVetoed('O PROTOCOLO DE AUSCHWITZ',wrong),true);
 assert.equal(reloaded.isVetoed(cover,wanted),false);
 // Outra capa: o mesmo candidato continua podendo aparecer.
 assert.equal(reloaded.isVetoed('O Anjo de Auschwitz',wrong),false);
 assert.deepEqual(reloaded.prioritize(cover,[wrong,wanted]),[wanted]);
 assert.deepEqual(reloaded.prioritize('O Anjo de Auschwitz',[wrong,wanted]),[wrong,wanted]);
 assert.deepEqual(excludeVetoed(storage,cover,[wrong,wanted]),[wanted]);
 assert.equal(reloaded.vetoSize(),1);
});

test('veto aceita título curto e linhas do OCR, rejeita item ou capa inválidos e desfaz',()=>{
 const storage=vetoStorage();
 const film={id:'tt8579674',type:'movie'};
 assert.equal(recordCoverVeto(storage,'1917',film),true);
 assert.equal(isVetoed(storage,['1917'],film),true);
 assert.equal(coverVetoSignature(['O PROTOCOLO DE','AUSCHWITZ']),coverVetoSignature('O Protocolo de Auschwitz'));
 assert.equal(recordCoverVeto(storage,'',film),false);
 assert.equal(recordCoverVeto(storage,'1917',{id:'invented',type:'movie'}),false);
 assert.equal(recordCoverVeto(storage,'1917',{id:'tt8579674'}),false);
 assert.equal(isVetoed(storage,'1917',null),false);
 assert.equal(removeCoverVeto(storage,'1917',film),true);
 assert.equal(isVetoed(storage,'1917',film),false);
 assert.equal(removeCoverVeto(storage,'1917',film),false);
});

test('o veredito mais recente manda: vetar derruba a confirmação e confirmar desfaz o veto',()=>{
 const storage=vetoStorage();
 const memory=createCaptureMemory(storage);
 const film={id:'tt0099772',type:'movie'},namesake={id:'tt0113309',type:'movie'};
 const cover='Hiroshima – A Guerra da Sobrevivência';
 assert.equal(memory.remember(cover,film),true);
 assert.equal(memory.veto(cover,film),true);
 assert.equal(memory.size(),0);
 assert.deepEqual(memory.prioritize(cover,[film,namesake]),[namesake]);
 assert.equal(memory.remember(cover,film),true);
 assert.equal(memory.isVetoed(cover,film),false);
 assert.deepEqual(memory.prioritize(cover,[namesake,film]),[film,namesake]);
});

test('storage corrompido não veta ninguém, o registro se recupera e clear apaga confirmações e vetos',()=>{
 const storage=vetoStorage();
 const memory=createCaptureMemory(storage);
 const film={id:'tt0099772',type:'movie'};
 const cover='Hiroshima – A Guerra da Sobrevivência';
 storage.setItem(COVER_VETO_KEY,'{quebrado');
 assert.equal(memory.isVetoed(cover,film),false);
 assert.deepEqual(memory.excludeVetoed(cover,[film]),[film]);
 assert.equal(memory.veto(cover,film),true);
 assert.equal(memory.isVetoed(cover,film),true);
 memory.clear();
 assert.equal(memory.size(),0);
 assert.equal(memory.vetoSize(),0);
 assert.equal(memory.isVetoed(cover,film),false);
});

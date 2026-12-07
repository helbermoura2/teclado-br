import test from 'node:test';
import assert from 'node:assert/strict';
import {createRemoteLibrary} from '../web/remote-library.js';

test('offline edits survive a reload, stay scoped and replay in order without duplicates', async()=>{
 const data=new Map();
 const storage={getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)};
 const a={base:'https://a.example',id:'demo'}, b={base:'https://b.example',id:'demo'};
 let scope=a, available=false;
 const calls=[];
 const factory=()=>createRemoteLibrary(storage,async(route,request)=>{
  if(!available)throw Error('Offline');
  calls.push([route,request.method]);
  return {items:request.method==='PUT'?[JSON.parse(request.body)]:[]};
 },()=>scope,()=>{});
 let remote=factory();
 const item={id:'tt1335975',type:'movie',name:'47 Ronin'};
 remote.remember(a,[item]);
 const put={method:'PUT',itemId:item.id,body:JSON.stringify({...item,status:'watched'})};
 assert.equal((await remote.mutate(a,put)).queued,true);
 await remote.mutate(a,put);
 await remote.mutate(a,{method:'DELETE',itemId:item.id});
 assert.equal(remote.read(a).pending.length,2);
 assert.deepEqual(remote.read(a).items,[item]);
 remote=factory();
 scope=b;
 available=true;
 await remote.flush();
 assert.deepEqual(calls,[]);
 assert.equal(remote.read(b).items,null);
 scope=a;
 await Promise.all([remote.flush(),remote.flush()]);
 assert.deepEqual(calls,[['/api/libraries/demo/items','PUT'],['/api/libraries/demo/items/tt1335975','DELETE']]);
 assert.deepEqual(remote.read(a),{items:[],pending:[]});
});

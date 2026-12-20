import {icon} from './icons.js';
const key=item=>`${item.type}:${item.id}`;
export const FEEDBACK_KEY='cena.feedback.v1';
export const SUGGESTION_OUTCOMES_KEY='cena.suggestion-outcomes.v1';
export function readFeedback(storage){try{return JSON.parse(storage.getItem(FEEDBACK_KEY)||'{}')||{};}catch{return {};}}
export function setFeedback(storage,item,value,now=Date.now()){if(!['like','dislike','seen',''].includes(value))throw Error('Preferência inválida.');const values=readFeedback(storage);if(value)values[key(item)]={value,at:now,item:{id:item.id,type:item.type,name:item.name,year:item.year||'',genres:item.genres||[],cast:item.cast||[],directors:item.directors||[],description:String(item.description||'').slice(0,4000)}};else delete values[key(item)];storage.setItem(FEEDBACK_KEY,JSON.stringify(values));}
// Feedback de um toque no cartão (Para você / Descobrir): aplica
// like/dislike/seen (ou '' para limpar) e devolve como desfazer restaurando
// o estado anterior EXATO — inclusive o `at` e o retrato do título que já
// estavam salvos, ou a ausência de registro. Desfazer duas vezes é no-op.
export function applyCardFeedback(storage,item,value,{now=Date.now()}={}){
 if(!['like','dislike','seen',''].includes(value))throw Error('Preferência inválida.');
 const id=key(item),previous=readFeedback(storage)[id]||null;
 const snapshot=previous?JSON.parse(JSON.stringify(previous)):null;
 setFeedback(storage,item,value,now);
 let undone=false;
 return {key:id,value,previous:snapshot,
  undo(){if(undone)return false;undone=true;const values=readFeedback(storage);
   if(snapshot)values[id]=snapshot;else delete values[id];
   storage.setItem(FEEDBACK_KEY,JSON.stringify(values));return true;}};
}
// Origem sugestão→quero/assistido registrada só no aparelho, sem rede:
// contador local por título e desfecho. O mesmo título+desfecho conta uma
// vez só (re-toque não infla); os totais são derivados dos títulos, então
// nunca divergem. Desfechos: 'want' (quero assistir), 'watched' (assistido)
// e 'dislike' (não combina); 'watchlist'/'seen' são aceitos como apelidos.
const OUTCOMES={want:'want',watchlist:'want',watched:'watched',seen:'watched',dislike:'dislike'};
export function readSuggestionOutcomes(storage){
 let titles={};
 try{titles=JSON.parse(storage?.getItem(SUGGESTION_OUTCOMES_KEY)||'null')?.titles||{};}catch{titles={};}
 if(!titles||typeof titles!=='object'||Array.isArray(titles))titles={};
 const counts={want:0,watched:0,dislike:0};
 for(const row of Object.values(titles))for(const outcome of Object.keys(counts))if(row?.[outcome])counts[outcome]++;
 return {counts,titles};
}
export function recordSuggestionOutcome(storage,item,outcome,{now=Date.now()}={}){
 const canonical=OUTCOMES[outcome];if(!canonical)throw Error('Desfecho inválido.');
 const {titles}=readSuggestionOutcomes(storage),id=key(item);
 const recorded=!titles[id]?.[canonical];
 if(recorded){
  titles[id]={...titles[id],[canonical]:now};
  const ids=Object.keys(titles);
  if(ids.length>1000){ids.sort((a,b)=>Math.max(...Object.values(titles[a]))-Math.max(...Object.values(titles[b])));for(const old of ids.slice(0,ids.length-1000))delete titles[old];}
  storage.setItem(SUGGESTION_OUTCOMES_KEY,JSON.stringify({v:1,titles}));
 }
 return {recorded,outcome:canonical,counts:readSuggestionOutcomes(storage).counts};
}
export function removeSuggestionOutcome(storage,item,outcome){
 const canonical=OUTCOMES[outcome];if(!canonical)throw Error('Desfecho inválido.');
 const {titles}=readSuggestionOutcomes(storage),id=key(item);
 if(!titles[id]?.[canonical])return false;
 delete titles[id][canonical];if(!Object.keys(titles[id]).length)delete titles[id];
 storage.setItem(SUGGESTION_OUTCOMES_KEY,JSON.stringify({v:1,titles}));return true;
}
export function mountFeedback(element,{item,storage,onSeen,onChange,toast}){const draw=()=>{const selected=readFeedback(storage)[key(item)]?.value;element.innerHTML='<h3>Combina com você?</h3><div class="feedback-actions"></div>';for(const [value,label]of [['like',icon('heart-line')+' Gostei'],['dislike','Não combina'],['seen',icon('check-line')+' Já assisti']]){const button=document.createElement('button');button.className='chip '+(selected===value?'selected':'');button.innerHTML=label;button.onclick=async()=>{try{if(value==='seen')await onSeen(item);const applied=applyCardFeedback(storage,item,selected===value?'':value);draw();onChange();toast(value==='dislike'?'Vou considerar isso nas próximas sugestões.':'Preferência salva.',value==='seen'?{}:{undo:async()=>{applied.undo();draw();onChange();toast('Preferência desfeita.');}});}catch(error){toast(error.message);}};element.lastElementChild.append(button);}};draw();}

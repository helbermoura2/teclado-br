export const normalizeTaste=value=>String(value||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
const themes=[['samurai',/\b(samurais?|ronins?|shoguns?)\b/],['zombie',/\b(zombie|zumbi|undead)\b/],['heist',/\b(heist|bank robbery|assalto a banco)\b/],['vampire',/\b(vampire|vampiro)\b/],['time travel',/\b(time travel|viagem no tempo)\b/],['martial arts',/\b(martial arts|kung fu|artes marciais)\b/],['space',/\b(outer space|spaceship|astronaut|espaconave)\b/],['gangster',/\b(gangster|mafia|mobster)\b/],['revenge',/\b(revenge|vinganca)\b/],['investigation',/\b(detective|investigation|investigacao|detetive)\b/]];
const labels={samurai:'samurais',zombie:'zumbis',heist:'assaltos',vampire:'vampiros','time travel':'viagem no tempo','martial arts':'artes marciais',space:'aventuras espaciais',gangster:'máfia',revenge:'vingança',investigation:'investigação'};
export function titleThemes(item){const text=normalizeTaste(`${item.name} ${item.originalName||''} ${item.description||''}`);return themes.filter(([,regex])=>regex.test(text)).map(([name])=>name);}
export const themeLabel=value=>labels[value]||value;

// --- Perfil de gosto visível/editável (tópicos 28+29) -----------------------
// Lógica pura: nenhum acesso a rede. O ajuste manual vive só no aparelho,
// na chave abaixo; quem ranqueia (recommendations.js) respeita boost/veto.
export const TASTE_PROFILE_KEY='cena.taste-profile.v1';
const DAY=86400000;
// Gêneros de um título, no mesmo formato que o ranking já usava: aceita
// `genres` (array) ou `genre` (string separada) e descarta "filme"/"serie".
export const titleGenres=item=>(Array.isArray(item?.genres)?item.genres:typeof item?.genre==='string'?item.genre.split(/[·,|]/):[]).map(value=>String(value).trim()).filter(value=>value&&!['filme','serie'].includes(normalizeTaste(value)));
const castOf=item=>(Array.isArray(item?.cast)?item.cast:[]).map(name=>String(name||'').trim()).filter(Boolean).slice(0,5);
const timestamp=value=>{const at=typeof value==='number'?value:Date.parse(value||'');return Number.isFinite(at)&&at>0?at:null;};
// Decaimento por recência: 1 hoje, ~0,68 em 6 meses, piso 0,35 (o passado
// continua contando, só pesa menos). Sem data conhecida, 0,7 — nem fresco
// nem antigo. Data futura é tratada como hoje.
export function recencyWeight(at,now=Date.now(),halfLifeDays=180){
 const time=timestamp(at);if(time===null)return .7;
 const ageDays=Math.max(0,(now-time)/DAY);
 return .35+.65*Math.pow(.5,ageDays/Math.max(1,halfLifeDays));
}
// Ajuste manual canônico: {v:1,genres:{<normalizado>:{mode,label}},actors:{…}}
// mode é 'boost' (destacar) ou 'veto' (nunca recomendar). A normalização
// também aceita formas soltas de UI ({boostGenres:[],vetoActors:[]} ou
// valores string) e devolve sempre a forma canônica.
export function normalizeTasteAdjustments(raw){
 const out={v:1,genres:{},actors:{}};
 const put=(kind,name,mode)=>{const label=String(name||'').trim(),key=normalizeTaste(label);if(!key||!['boost','veto'].includes(mode))return;out[kind][key]={mode,label};};
 const read=(kind,entries)=>{if(!entries||typeof entries!=='object')return;for(const [name,row]of Object.entries(entries))put(kind,row?.label||name,typeof row==='string'?row:row?.mode);};
 if(raw&&typeof raw==='object'){
  read('genres',raw.genres);read('actors',raw.actors);
  for(const name of raw.boostGenres||[])put('genres',name,'boost');
  for(const name of raw.vetoGenres||[])put('genres',name,'veto');
  for(const name of raw.boostActors||[])put('actors',name,'boost');
  for(const name of raw.vetoActors||[])put('actors',name,'veto');
 }
 return out;
}
export function readTasteAdjustments(storage){
 try{return normalizeTasteAdjustments(JSON.parse(storage?.getItem(TASTE_PROFILE_KEY)||'null'));}
 catch{return normalizeTasteAdjustments(null);}
}
export function saveTasteAdjustments(storage,adjustments){
 const value=normalizeTasteAdjustments(adjustments);
 storage.setItem(TASTE_PROFILE_KEY,JSON.stringify(value));return value;
}
// Liga/desliga um ajuste e persiste. kind: 'genre'|'actor';
// mode: 'boost'|'veto'|null (null remove). Devolve os ajustes atualizados.
export function setTasteAdjustment(storage,kind,name,mode){
 if(!['genre','actor'].includes(kind))throw Error('Tipo de ajuste inválido.');
 if(mode!==null&&!['boost','veto'].includes(mode))throw Error('Ajuste inválido.');
 const adjustments=readTasteAdjustments(storage),bucket=kind==='genre'?'genres':'actors',key=normalizeTaste(name);
 if(!key)throw Error('Nome inválido.');
 if(mode)adjustments[bucket][key]={mode,label:String(name).trim()};else delete adjustments[bucket][key];
 return saveTasteAdjustments(storage,adjustments);
}
export const tasteAdjustmentFor=(adjustments,kind,name)=>normalizeTasteAdjustments(adjustments)[kind==='genre'?'genres':'actors'][normalizeTaste(name)]?.mode||null;

// Perfil calculado dos dados que o app já tem: biblioteca (assistidos e,
// fraco, quero assistir) + feedback (gostei pesa mais, não combina subtrai,
// já assisti conta como assistido). Um título conta uma vez só, pelo sinal
// mais forte; cada sinal é multiplicado pela recência. `notes` (nota
// pessoal 0–10) modula o peso quando existe. Os ajustes manuais entram como
// `adjustment`/`effectiveWeight` sem apagar o peso calculado — a UI mostra
// os dois e o usuário pode desfazer o ajuste. Linhas vetadas/destacadas sem
// histórico também aparecem (peso 0), para o veto nunca ficar invisível.
export function buildTasteProfile({items=[],feedback={},notes={},now=Date.now(),adjustments=null,limit=12}={}){
 const manual=normalizeTasteAdjustments(adjustments);
 const titles=new Map();
 const offer=(item,base,at)=>{
  if(!item||!['movie','series'].includes(item.type)||!/^tt\d{5,12}$/.test(item.id||''))return;
  const key=`${item.type}:${item.id}`,time=timestamp(at)??timestamp(item.watchedAt)??timestamp(item.addedAt);
  const current=titles.get(key);
  if(!current){titles.set(key,{item,base,at:time});return;}
  // Gostei vence qualquer outro sinal do mesmo título; sem gostei, o sinal
  // negativo vence o positivo fraco (assistiu e não combinou ≠ gosto).
  const stronger=base>current.base&&base>=1.6||current.base<1.6&&(base<0||current.base>=0&&base>current.base);
  titles.set(key,{item:current.item.genres?.length||current.item.cast?.length?current.item:item,base:stronger?base:current.base,at:Math.max(current.at||0,time||0)||null});
 };
 for(const item of items||[]){
  const seen=item?.status==='watched'||Number(item?.watchedEpisodes)>0;
  if(seen)offer(item,1);
  else if(item?.status==='watchlist')offer(item,.3);
 }
 for(const row of Object.values(feedback||{})){
  if(!row?.item)continue;
  if(row.value==='like')offer(row.item,1.6,row.at);
  else if(row.value==='seen')offer(row.item,.8,row.at);
  else if(row.value==='dislike')offer(row.item,-1.2,row.at);
 }
 const tally=(bucket,name,weight)=>{
  const key=normalizeTaste(name);if(!key)return;
  const row=bucket.get(key)||{key,name:String(name).trim(),weight:0,titles:0};
  row.weight+=weight;if(weight>0)row.titles++;bucket.set(key,row);
 };
 const genreRows=new Map(),actorRows=new Map();
 for(const {item,base,at}of titles.values()){
  let weight=base*recencyWeight(at,now);
  const rawRating=String(notes?.[`${item.type}:${item.id}`]?.rating??'').trim();
  const rating=Number(rawRating.replace(',','.'));
  if(base>0&&rawRating!==''&&Number.isFinite(rating)&&rating>=0&&rating<=10)weight*=Math.max(.15,rating/7);
  for(const genre of titleGenres(item))tally(genreRows,genre,weight);
  castOf(item).forEach((name,index)=>tally(actorRows,name,weight*[1,.85,.7,.55,.45][index]));
 }
 const finish=(rows,bucket)=>{
  for(const [key,{mode,label}]of Object.entries(manual[bucket]))
   if(!rows.has(key))rows.set(key,{key,name:label,weight:0,titles:0});
  return [...rows.values()]
   .map(row=>{const adjustment=manual[bucket][row.key]?.mode||null;
    return {...row,weight:Math.round(row.weight*1000)/1000,adjustment,
     effectiveWeight:adjustment==='veto'?0:Math.round((row.weight+(adjustment==='boost'?2:0))*1000)/1000};})
   .filter(row=>row.weight>0||row.adjustment)
   .sort((a,b)=>b.effectiveWeight-a.effectiveWeight||b.weight-a.weight||a.name.localeCompare(b.name))
   .slice(0,Math.max(0,limit));
 };
 return {genres:finish(genreRows,'genres'),actors:finish(actorRows,'actors'),adjustments:manual};
}

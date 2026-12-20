// Memória local das capturas: confirmações ("Correto") e vetos ("Errado").
// Tudo fica só no aparelho, no storage injetado; nada sai daqui.
//
// - Confirmação: assinatura exigente (texto longo o bastante para não
//   priorizar o título errado numa capa parecida).
// - Veto: o usuário marcou aquele candidato como errado para aquela capa.
//   A assinatura é mais permissiva (título curto como "1917" também veta),
//   porque é um ato explícito dele, não uma inferência do app. O veto vale
//   só para a mesma assinatura de capa + mesmo título; outra capa, mesmo
//   candidato, continua aparecendo.

const key='cena.capture.confirmations.v1';
export const COVER_VETO_KEY='cena.cover-veto.v1';
const limit=200;

const normalize=text=>String(text||'').normalize('NFD').replace(/\p{Diacritic}/gu,'')
 .toLocaleLowerCase('pt-BR').replace(/[^\p{L}\p{N}]+/gu,' ').trim();

function signature(text){
 const normalized=normalize(text);
 return normalized.length>=12 && normalized.length<=160 && normalized.split(' ').length>=3 ? normalized : '';
}

// Assinatura da capa para o veto: aceita o texto lido (string) ou as linhas
// do OCR (array). Record e consulta precisam usar a mesma evidência para
// casarem (ex.: capture.reading nos dois lados).
export function coverVetoSignature(cover){
 const text=Array.isArray(cover)?cover.filter(line=>typeof line==='string').join(' '):cover;
 const normalized=normalize(text);
 return normalized.length>=2 && normalized.length<=240 ? normalized : '';
}

const identity=item=>item&&['movie','series'].includes(item.type)&&/^tt\d{5,12}$/.test(item.id||'')
 ? item.type+':'+item.id : '';

function readRows(storage,storageKey,valid){
 try{
  const rows=JSON.parse(storage.getItem(storageKey)||'[]');
  return Array.isArray(rows)?rows.filter(valid).slice(0,limit):[];
 }catch{return [];}
}
const readConfirmations=storage=>readRows(storage,key,row=>row&&typeof row.title==='string'&&typeof row.item==='string');
const readVetoes=storage=>readRows(storage,COVER_VETO_KEY,row=>row&&typeof row.cover==='string'&&typeof row.item==='string');
const writeRows=(storage,storageKey,rows)=>storage.setItem(storageKey,JSON.stringify(rows.slice(0,limit)));

// "Errado" nesta capa: persiste o veto e derruba uma confirmação anterior
// do mesmo par capa+título (o veredito mais recente do usuário manda).
export function recordCoverVeto(storage,cover,item){
 const coverSignature=coverVetoSignature(cover),id=identity(item);
 if(!coverSignature||!id)return false;
 writeRows(storage,COVER_VETO_KEY,[{cover:coverSignature,item:id},
  ...readVetoes(storage).filter(row=>!(row.cover===coverSignature&&row.item===id))]);
 const confirmations=readConfirmations(storage);
 const kept=confirmations.filter(row=>!(row.title===coverSignature&&row.item===id));
 if(kept.length!==confirmations.length)writeRows(storage,key,kept);
 return true;
}

export function isVetoed(storage,cover,item){
 const coverSignature=coverVetoSignature(cover),id=identity(item);
 if(!coverSignature||!id)return false;
 return readVetoes(storage).some(row=>row.cover===coverSignature&&row.item===id);
}

// Desfazer o "Errado" (toast com Desfazer): o candidato volta a poder
// aparecer para esta capa.
export function removeCoverVeto(storage,cover,item){
 const coverSignature=coverVetoSignature(cover),id=identity(item);
 if(!coverSignature||!id)return false;
 const vetoes=readVetoes(storage);
 const kept=vetoes.filter(row=>!(row.cover===coverSignature&&row.item===id));
 if(kept.length===vetoes.length)return false;
 writeRows(storage,COVER_VETO_KEY,kept);
 return true;
}

// Exclui dos resultados os candidatos vetados para esta capa. Sem veto
// aplicável, devolve a lista como veio.
export function excludeVetoed(storage,cover,items){
 const coverSignature=coverVetoSignature(cover);
 if(!coverSignature||!Array.isArray(items)||!items.length)return items;
 const vetoed=new Set(readVetoes(storage).filter(row=>row.cover===coverSignature).map(row=>row.item));
 return vetoed.size?items.filter(item=>!vetoed.has(identity(item))):items;
}

export function createCaptureMemory(storage){
 return {
  remember(text,item){
   const title=signature(text),id=identity(item);
   if(!title||!id)return false;
   writeRows(storage,key,[{title,item:id},...readConfirmations(storage).filter(row=>row.title!==title)]);
   // Confirmar depois de vetar desfaz o veto do mesmo par.
   removeCoverVeto(storage,text,item);
   return true;
  },
  // Resultados futuros da mesma capa: vetados fora, confirmado primeiro.
  prioritize(text,items){
   const visible=excludeVetoed(storage,text,items);
   const title=signature(text);
   const saved=title&&readConfirmations(storage).find(row=>row.title===title);
   const preferred=saved&&visible.find(item=>identity(item)===saved.item);
   return preferred?[preferred,...visible.filter(item=>item!==preferred)]:visible;
  },
  veto:(cover,item)=>recordCoverVeto(storage,cover,item),
  isVetoed:(cover,item)=>isVetoed(storage,cover,item),
  removeVeto:(cover,item)=>removeCoverVeto(storage,cover,item),
  excludeVetoed:(cover,items)=>excludeVetoed(storage,cover,items),
  size:()=>readConfirmations(storage).length,
  vetoSize:()=>readVetoes(storage).length,
  // Apagar a memória das capturas apaga confirmações E vetos.
  clear:()=>{storage.setItem(key,'[]');storage.setItem(COVER_VETO_KEY,'[]');},
 };
}

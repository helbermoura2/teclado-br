const modes = [
  ['flatrate', 'Assinatura'], ['free', 'Grátis'], ['ads', 'Com anúncios'],
  ['rent', 'Aluguel'], ['buy', 'Compra'],
];

export function availabilityRows(value) {
  return modes.flatMap(([mode, label]) => {
    const raw = value?.groups?.[mode];
    if (!Array.isArray(raw)) return [];
    const names = [...new Set(raw.filter(name => typeof name === 'string' && name.trim()).map(name => name.trim().slice(0, 60)))];
    return names.length ? [{ label, names }] : [];
  });
}

export function cinemaLabel(date) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || '');
  return match ? `Estreia prevista no cinema · ${match[3]}/${match[2]}/${match[1]}` : '';
}

export function storyAvailability(value, watchedInCinema=false) {
  const rows=availabilityRows(value);
  const limit=watchedInCinema?2:3;
  const selected=rows.slice(0,limit);
  const rental=rows.find(row=>row.label==='Aluguel');
  if(rental&&!selected.includes(rental))selected[limit-1]=rental;
  return [...selected.map(({label,names})=>label+' · '+names.slice(0,3).join(', ')),...(watchedInCinema?['Cinema · Assisti no cinema']:[])];
}

// --- Rodada 3 (tópicos 6+22): ficha reorganizada + Onde assistir útil ---

// JustWatch sem API gratuita: só link externo para a busca do JustWatch
// Brasil, sem scraping (regra firmada). Título + ano desambiguam homônimo.
export function justWatchSearchUrl(item) {
  const query = [String(item?.name || '').trim(), String(item?.year || '').trim()]
    .filter(Boolean).join(' ').slice(0, 150);
  return 'https://www.justwatch.com/br/busca?q=' + encodeURIComponent(query);
}

// Nome de serviço comparável: caixa e espaços não criam serviço novo.
export function normalizeService(name) {
  return String(name || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR').slice(0, 60);
}

export function readMyServices(storage) {
  try {
    const raw = JSON.parse(storage.getItem('cena.myServices.v1') || '[]');
    if (!Array.isArray(raw)) return [];
    return [...new Set(raw.map(normalizeService).filter(Boolean))].slice(0, 40);
  } catch { return []; }
}

export function toggleMyService(storage, name) {
  const key = normalizeService(name);
  if (!key) return readMyServices(storage);
  const current = readMyServices(storage);
  const next = current.includes(key) ? current.filter(row => row !== key) : [...current, key].slice(0, 40);
  storage.setItem('cena.myServices.v1', JSON.stringify(next));
  return next;
}

// Filtro "Só nos meus serviços": mantém só os serviços marcados, em todas
// as modalidades; linha que esvazia some. Sem marcação, nada é inventado:
// o chamador mostra o estado honesto de "marque seus serviços".
export function filterAvailabilityRows(rows, myServices, onlyMine) {
  if (!onlyMine) return rows;
  const mine = new Set((myServices || []).map(normalizeService).filter(Boolean));
  if (!mine.size) return [];
  return rows
    .map(row => ({ label: row.label, names: row.names.filter(name => mine.has(normalizeService(name))) }))
    .filter(row => row.names.length);
}

// Cache persistente da disponibilidade (tópico 22): reabrir a ficha mostra
// a última consulta real com a idade dela, nunca dado inventado. TTL de
// 24h só decide se vale reconsultar; o cache velho continua exibido com
// idade honesta enquanto a nova consulta não volta.
export const AVAILABILITY_CACHE_KEY = 'cena.availability.cache.v1';
export const AVAILABILITY_TTL_MS = 24 * 60 * 60 * 1000;

export function readAvailabilityCache(storage, key) {
  try {
    const all = JSON.parse(storage.getItem(AVAILABILITY_CACHE_KEY) || '{}');
    const entry = all && typeof all === 'object' ? all[key] : null;
    if (!entry || typeof entry !== 'object' || !Number.isFinite(entry.at)) return null;
    if (!entry.value || typeof entry.value !== 'object' || entry.value.error) return null;
    return { value: entry.value, at: entry.at };
  } catch { return null; }
}

export function writeAvailabilityCache(storage, key, value, now = Date.now()) {
  if (!value || typeof value !== 'object' || value.error) return false;
  try {
    const all = JSON.parse(storage.getItem(AVAILABILITY_CACHE_KEY) || '{}');
    const map = all && typeof all === 'object' && !Array.isArray(all) ? all : {};
    map[key] = { value, at: now };
    // Teto de entradas: sai a consulta mais antiga, nunca a recém-gravada.
    const keys = Object.keys(map);
    if (keys.length > 120) {
      keys.sort((a, b) => (map[a]?.at || 0) - (map[b]?.at || 0));
      for (const old of keys.slice(0, keys.length - 120)) if (old !== key) delete map[old];
    }
    storage.setItem(AVAILABILITY_CACHE_KEY, JSON.stringify(map));
    return true;
  } catch { return false; }
}

export function availabilityIsFresh(entry, now = Date.now()) {
  return Boolean(entry && Number.isFinite(entry.at) && now - entry.at < AVAILABILITY_TTL_MS);
}

// Idade da consulta em linguagem honesta, sem precisão inventada.
export function availabilityAgeLabel(at, now = Date.now()) {
  if (!Number.isFinite(at)) return '';
  const minutes = Math.max(0, Math.floor((now - at) / 60000));
  if (minutes < 2) return 'Consultado agora há pouco';
  if (minutes < 60) return `Consultado há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Consultado há ${hours} ${hours === 1 ? 'hora' : 'horas'}`;
  const days = Math.floor(hours / 24);
  return `Consultado há ${days} ${days === 1 ? 'dia' : 'dias'}`;
}

// Serviços de assinatura que apareceram desde a última consulta guardada:
// base do aviso "entrou num serviço seu" (tópico 22). Só compara dado real
// anterior com dado real novo; sem anterior, não afirma novidade.
export function newSubscriptionServices(previousValue, nextValue, myServices) {
  if (!previousValue || !nextValue) return [];
  const before = new Set(availabilityRows(previousValue)
    .filter(row => row.label === 'Assinatura' || row.label === 'Grátis' || row.label === 'Com anúncios')
    .flatMap(row => row.names.map(normalizeService)));
  const mine = new Set((myServices || []).map(normalizeService).filter(Boolean));
  return availabilityRows(nextValue)
    .filter(row => row.label === 'Assinatura' || row.label === 'Grátis' || row.label === 'Com anúncios')
    .flatMap(row => row.names)
    .filter(name => mine.has(normalizeService(name)) && !before.has(normalizeService(name)));
}

// Primário contextual do rodapé fixo da ficha (tópico 6): uma ação
// principal óbvia por estado, nunca botão inerte "Está na minha lista".
// Série em Quero assistir não vira "Já assisti" de uma vez: o primário
// leva aos episódios, onde o progresso é registrado de verdade.
export function detailPrimaryAction(saved, item) {
  if (!saved) return { kind: 'add', label: 'Quero assistir', icon: 'bookmark-line' };
  if (saved.status === 'watched') return { kind: 'rate', label: 'Avaliar / Rever', icon: 'star-line' };
  if (item?.type === 'series') return { kind: 'episodes', label: 'Ver episódios', icon: 'tv-line' };
  return { kind: 'watched', label: 'Já assisti', icon: 'check-line' };
}

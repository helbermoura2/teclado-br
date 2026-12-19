// Estados completos (0.28.43, tópicos 7+11): vazio por contexto,
// toast com Desfazer, confirmação só no irreversível e erro honesto.
// Módulo puro: quem desenha é view-components/app; aqui só o contrato.
export const TOAST_UNDO_MS = 6000;
export const TOAST_MS = 4500;
export const SKELETON_TIMEOUT_MS = 8000;

// Um vazio por status, cada um com forma própria e próximo passo óbvio.
// `action` é o passo primário; `secondary` é a saída alternativa.
export const EMPTY_STATES = {
  watchlist: {
    icon: 'bookmark-line', status: 'watchlist',
    title: 'Sua fila está vazia',
    phrase: 'Nenhum título esperando aqui. Fotografe uma capa ou busque pelo nome para montar sua próxima sessão.',
    action: {id: 'scan', label: 'Fotografar capa'},
    secondary: {id: 'search', label: 'Buscar título'},
  },
  watched: {
    icon: 'check-line', status: 'watched',
    title: 'Nada assistido ainda',
    phrase: 'Quando você marcar um título como assistido, ele entra para a sua história aqui.',
    action: {id: 'queue', label: 'Ver minha fila'},
    secondary: {id: 'discover', label: 'Descobrir títulos'},
  },
  progress: {
    icon: 'time-line', status: 'progress',
    title: 'Nada em andamento',
    phrase: 'Séries e filmes começados aparecem aqui com o progresso confirmado das suas contas.',
    action: {id: 'home', label: 'Continuar assistindo'},
    secondary: {id: 'queue', label: 'Ver minha fila'},
  },
  all: {
    icon: 'film-line', status: 'all',
    title: 'Sua próxima sessão começa aqui',
    phrase: 'Busque um título ou fotografe uma capa para começar sua lista.',
    action: {id: 'search', label: 'Buscar título'},
    secondary: {id: 'scan', label: 'Fotografar capa'},
  },
};
export const emptyStateFor = status => EMPTY_STATES[status] || EMPTY_STATES.all;

// Confirmação só no irreversível, pelo nome, dizendo o que acontece de
// verdade e que não tem Desfazer. Ação reversível não confirma: sai na
// hora e volta pelo Desfazer do toast.
export function irreversibleConfirmText(name, consequence) {
  const label = String(name || '').trim();
  const effect = String(consequence || '').trim();
  return `Apagar ${label ? `“${label}”` : 'isto'}?${effect ? ` ${effect}` : ''} Não tem Desfazer.`;
}

// Erro declarando o dado salvo: o que continua valendo, com idade real
// quando conhecida. Nunca inventa horário.
export function savedDataLabel({count = 0, at = 0, now = Date.now()} = {}) {
  const total = Number(count) || 0;
  if (!total) return 'Nenhum dado salvo foi perdido.';
  const titles = `${total} ${total === 1 ? 'título salvo' : 'títulos salvos'}`;
  const stamp = Number(at) || 0;
  if (!stamp || stamp > now) return `Mostrando a última lista salva (${titles}) — nada se perdeu.`;
  const when = new Date(stamp);
  const sameDay = when.toDateString() === new Date(now).toDateString();
  const time = when.toLocaleTimeString('pt-BR', {hour: '2-digit', minute: '2-digit'});
  const day = sameDay ? `hoje às ${time}` : `de ${when.toLocaleDateString('pt-BR')} às ${time}`;
  return `Mostrando a última lista salva, ${day} (${titles}) — nada se perdeu.`;
}

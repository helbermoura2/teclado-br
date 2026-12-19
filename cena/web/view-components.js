import {icon, statusIcon} from './icons.js';
import {emptyStateFor} from './states.js';
export const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function tabState(selected,panel){
 return `aria-selected="${selected}" aria-controls="${panel}" tabindex="${selected?0:-1}"`;
}
export function chartValues(rows){
 return `<ul class="sr-only">${rows.map(([key,value])=>`<li>${escape(key)} — ${escape(value)}</li>`).join('')}</ul>`;
}
export function empty(text = 'Sua próxima sessão começa aqui', sub = 'Busque um título ou fotografe uma capa para começar sua lista.') { return `<div class="empty"><div class="empty-icon">${icon('film-line',32)}</div><h3>${escape(text)}</h3><p>${escape(sub)}</p><button class="secondary" id="empty-search">Buscar título</button></div>`; }
// Vazio por status (0.28.43): forma + título + frase honesta + próximo
// passo. O clique é ligado por quem renderiza (data-empty-action).
export function emptyState(status) {
  const state = emptyStateFor(status);
  const button = (step, primary) => step ? `<button class="${primary ? 'primary' : 'secondary'}" data-empty-action="${step.id}">${escape(step.label)}</button>` : '';
  return `<div class="empty empty-state" data-status="${state.status}"><div class="empty-icon" aria-hidden="true">${status === 'all' ? icon(state.icon, 32) : statusIcon(state.status, 32)}</div><h3>${escape(state.title)}</h3><p>${escape(state.phrase)}</p><div class="empty-actions">${button(state.action, true)}${button(state.secondary, false)}</div></div>`;
}
export function loading(message) {
  return `<div class="loading view-loading" role="status"><span aria-hidden="true"></span>${escape(message)}</div>`;
}
export function skeletonGrid(message, rail = false, count = 6) {
  const cards = Array.from({length: count}, () => '<div class="skeleton-card" aria-hidden="true"><div class="skeleton-poster"></div><div class="skeleton-line"></div><div class="skeleton-line short"></div></div>').join('');
  return `<div class="skeleton-wrap" role="status" aria-label="${escape(message)}"><span class="sr-only">${escape(message)}</span><div class="${rail ? 'skeleton-rail' : 'skeleton-grid'}" aria-hidden="true">${cards}</div></div>`;
}
export function loadError(message, retryAttribute, savedLabel = '') {
  return `<div class="notice view-error"><p role="alert">${escape(message)}</p>${savedLabel ? `<p class="saved-data">${escape(savedLabel)}</p>` : ''}<button class="secondary" ${retryAttribute}>Tentar novamente</button></div>`;
}

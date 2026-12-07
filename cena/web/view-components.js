export const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function tabState(selected,panel){
 return `aria-selected="${selected}" aria-controls="${panel}" tabindex="${selected?0:-1}"`;
}
export function chartValues(rows){
 return `<ul class="sr-only">${rows.map(([key,value])=>`<li>${escape(key)} — ${escape(value)}</li>`).join('')}</ul>`;
}
export function empty(text = 'Sua próxima sessão começa aqui', sub = 'Busque um título ou fotografe uma capa para começar sua lista.') { return `<div class="empty"><div class="empty-icon">✧</div><h3>${escape(text)}</h3><p>${escape(sub)}</p><button class="secondary" id="empty-search">Buscar título</button></div>`; }
export function loading(message) {
  return `<div class="loading view-loading" role="status"><span aria-hidden="true"></span>${escape(message)}</div>`;
}
export function loadError(message, retryAttribute) {
  return `<div class="notice view-error"><p role="alert">${escape(message)}</p><button class="secondary" ${retryAttribute}>Tentar novamente</button></div>`;
}

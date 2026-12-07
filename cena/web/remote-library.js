// Snapshots and queued requests are isolated by the selected server and library.
export function createRemoteLibrary(storage, api, current, changed) {
  const running = new Map();
  const key = scope => 'cena.remote-library.v1:' + JSON.stringify([scope.base, scope.id]);

  function read(scope) {
    try {
      const state = JSON.parse(storage.getItem(key(scope)) || '{}');
      return {items: Array.isArray(state.items) ? state.items : null, pending: Array.isArray(state.pending) ? state.pending : []};
    } catch { return {items: null, pending: []}; }
  }
  const write = (scope, state) => storage.setItem(key(scope), JSON.stringify(state));
  const active = scope => {
    const selected = current();
    return selected && key(selected) === key(scope);
  };
  function remember(scope, items) {
    const state = read(scope);
    write(scope, {...state, items});
  }
  function flush(scope = current()) {
    if (!scope || !active(scope)) return Promise.resolve(null);
    const scopeKey = key(scope);
    if (running.has(scopeKey)) return running.get(scopeKey);
    const send = async () => {
      let error = null;
      while (active(scope)) {
        const entry = read(scope).pending[0];
        if (!entry) break;
        const route = `/api/libraries/${scope.id}/items`;
        let result;
        try {
          result = await api(entry.method === 'DELETE' ? route+'/'+entry.itemId : route,
            {method:entry.method, ...(entry.body?{body:entry.body}:{})});
          if (!Array.isArray(result.items)) throw Error('Resposta inválida da lista.');
        } catch (failure) {
          error = failure;
          if([400,404,409,413,422].includes(failure.status)){
            const latest=read(scope);
            write(scope,{...latest,pending:latest.pending.filter(row=>row.ticket!==entry.ticket)});
          }
          break;
        }
        const latest = read(scope);
        write(scope, {items:result.items,pending:latest.pending.filter(row=>row.ticket!==entry.ticket)});
        if (active(scope)) changed(result.items);
      }
      return error;
    };
    const locks=globalThis.navigator?.locks;
    const job=(locks?locks.request(scopeKey,send):send()).catch(error=>error).finally(()=>{running.delete(scopeKey);if(active(scope))changed();});
    running.set(scopeKey,job);
    return job;
  }
  async function mutate(scope, {method,itemId,body}) {
    const state = read(scope);
    const last = state.pending.at(-1);
    if (!(last?.method===method && last?.itemId===itemId && last?.body===body)) {
      if (state.pending.length>=100) throw Error('A fila da lista está cheia. Sincronize as alterações pendentes.');
      state.pending.push({method,itemId,body,ticket:crypto.getRandomValues(new Uint32Array(4)).join('-')});
      write(scope,state);
    }
    const error = await flush(scope);
    const latest = read(scope);
    return {items:latest.items,queued:latest.pending.length>0,error};
  }
  return {read, remember, flush, mutate};
}

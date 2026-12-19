import test from 'node:test';
import assert from 'node:assert/strict';
import {EMPTY_STATES, emptyStateFor, irreversibleConfirmText, savedDataLabel, TOAST_UNDO_MS, SKELETON_TIMEOUT_MS} from '../web/states.js';
import {emptyState, loadError} from '../web/view-components.js';

test('vazio por status: forma própria e próximo passo em cada um', () => {
  for (const status of ['watchlist', 'watched', 'progress', 'all']) {
    const state = emptyStateFor(status);
    assert.equal(state.status, status);
    assert.ok(state.title && state.phrase && state.action.label, status);
    const html = emptyState(status);
    assert.match(html, new RegExp(`data-status="${status}"`));
    assert.match(html, /data-empty-action=/);
    assert.ok(html.includes(state.action.label), status);
  }
  assert.equal(emptyStateFor('watchlist').action.label, 'Fotografar capa');
  assert.equal(emptyStateFor('watched').action.label, 'Ver minha fila');
  assert.equal(emptyStateFor('progress').action.label, 'Continuar assistindo');
  assert.equal(emptyStateFor('desconhecido'), EMPTY_STATES.all);
});

test('confirmação só no irreversível, pelo nome e sem Desfazer', () => {
  const text = irreversibleConfirmText('Favoritos', 'A lista some deste aparelho.');
  assert.match(text, /“Favoritos”/);
  assert.match(text, /Não tem Desfazer/);
});

test('erro declara o dado salvo com idade real, sem inventar', () => {
  const now = new Date('2026-12-19T20:00:00').getTime();
  const at = new Date('2026-12-19T18:12:00').getTime();
  assert.match(savedDataLabel({count: 12, at, now}), /última lista salva, hoje às 18:12 \(12 títulos salvos\) — nada se perdeu/);
  assert.match(savedDataLabel({count: 0, at, now}), /Nenhum dado salvo foi perdido/);
  assert.doesNotMatch(savedDataLabel({count: 3, at: 0, now}), /às/);
  const html = loadError('Não consegui carregar.', 'data-retry-library', savedDataLabel({count: 1, at, now}));
  assert.match(html, /saved-data/);
  assert.match(html, /Tentar novamente/);
});

test('tempos do contrato: Desfazer ~6s, skeleton teto ~8s', () => {
  assert.equal(TOAST_UNDO_MS, 6000);
  assert.equal(SKELETON_TIMEOUT_MS, 8000);
});

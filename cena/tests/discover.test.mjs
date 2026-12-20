import test from 'node:test';
import assert from 'node:assert/strict';
import {groupRecommendations} from '../web/discover.js';

const row = (id, reason) => ({id, type: 'movie', name: id, recommendationReason: reason});

test('motivos repetidos viram uma prateleira só, na ordem do motor', () => {
  const shelves = groupRecommendations([
    row('a', 'Temas em comum: espaço com Interstellar.'),
    row('b', 'Drama em comum com Interestelar.'),
    row('c', 'Temas em comum: espaço com Interstellar.'),
    row('d', 'Drama em comum com Interestelar.'),
  ]);
  assert.equal(shelves.length, 2);
  assert.equal(shelves[0].title, 'Temas em comum: espaço com Interstellar.');
  assert.deepEqual(shelves[0].items.map(item => item.id), ['a', 'c']);
  assert.deepEqual(shelves[1].items.map(item => item.id), ['b', 'd']);
});

test('motivos únicos se juntam sem perder nenhum título', () => {
  const shelves = groupRecommendations([
    row('a', 'Elenco em comum: X, de Um.'),
    row('b', 'Elenco em comum: Y, de Dois.'),
    row('c', 'Elenco em comum: Z, de Três.'),
  ]);
  assert.equal(shelves.length, 1);
  assert.equal(shelves[0].title, 'Mais perto do seu gosto');
  assert.deepEqual(shelves[0].items.map(item => item.id), ['a', 'b', 'c']);
});

test('um título só mantém o motivo real como título da prateleira', () => {
  const shelves = groupRecommendations([row('a', 'Drama em comum com Um.')]);
  assert.equal(shelves[0].title, 'Drama em comum com Um.');
  assert.equal(groupRecommendations([]).length, 0);
  assert.equal(groupRecommendations([row('a', '')])[0].title,
    'Uma descoberta do catálogo para ampliar suas opções.');
});

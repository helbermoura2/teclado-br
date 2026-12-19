import {test} from 'node:test';
import assert from 'node:assert/strict';
import {availabilityRows, cinemaLabel} from '../web/availability.js';

test('keeps rentals and subscription availability distinct', () => {
  assert.deepEqual(availabilityRows({groups:{flatrate:['A',' A '],rent:['B'],buy:['C']}}), [
    {label:'Assinatura',names:['A']}, {label:'Aluguel',names:['B']}, {label:'Compra',names:['C']}
  ]);
  assert.deepEqual(availabilityRows({error:true}), []);
});
test('a film release date describes a planned premiere', () => {
  assert.equal(cinemaLabel('2027-01-15'), 'Estreia prevista no cinema · 15/01/2027');
  assert.equal(cinemaLabel(''), '');
});

import {
  justWatchSearchUrl, normalizeService, readMyServices, toggleMyService,
  filterAvailabilityRows, readAvailabilityCache, writeAvailabilityCache,
  availabilityIsFresh, availabilityAgeLabel, newSubscriptionServices,
  detailPrimaryAction,
} from '../web/availability.js';

const fakeStorage = () => {
  const map = new Map();
  return { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)) };
};

test('justwatch external search carries title and year, nothing scraped', () => {
  assert.equal(
    justWatchSearchUrl({name: 'Interstellar', year: '2014'}),
    'https://www.justwatch.com/br/busca?q=Interstellar%202014');
  assert.equal(justWatchSearchUrl({name: 'A & B'}), 'https://www.justwatch.com/br/busca?q=A%20%26%20B');
});

test('my services toggle persists normalized and filter keeps only mine', () => {
  const storage = fakeStorage();
  assert.deepEqual(readMyServices(storage), []);
  toggleMyService(storage, '  Prime   Video ');
  toggleMyService(storage, 'Netflix');
  assert.deepEqual(readMyServices(storage), ['prime video', 'netflix']);
  toggleMyService(storage, 'NETFLIX');
  assert.deepEqual(readMyServices(storage), ['prime video']);
  const rows = [
    {label: 'Assinatura', names: ['Prime Video', 'Max']},
    {label: 'Aluguel', names: ['Apple TV']},
  ];
  assert.deepEqual(filterAvailabilityRows(rows, ['prime video'], true),
    [{label: 'Assinatura', names: ['Prime Video']}]);
  assert.deepEqual(filterAvailabilityRows(rows, [], true), []);
  assert.deepEqual(filterAvailabilityRows(rows, [], false), rows);
  assert.equal(normalizeService('  Disney+ '), 'disney+');
});

test('availability cache persists with honest age and ttl', () => {
  const storage = fakeStorage();
  const value = {groups: {flatrate: ['Prime Video']}};
  assert.equal(readAvailabilityCache(storage, 'movie:tt0816692'), null);
  assert.equal(writeAvailabilityCache(storage, 'movie:tt0816692', value, 1000000), true);
  assert.equal(writeAvailabilityCache(storage, 'movie:tt1', {error: true}, 1000000), false);
  const entry = readAvailabilityCache(storage, 'movie:tt0816692');
  assert.deepEqual(entry.value, value);
  assert.equal(availabilityIsFresh(entry, 1000000 + 60 * 60000), true);
  assert.equal(availabilityIsFresh(entry, 1000000 + 25 * 3600000), false);
  assert.equal(availabilityAgeLabel(1000000, 1000000 + 30000), 'Consultado agora há pouco');
  assert.equal(availabilityAgeLabel(1000000, 1000000 + 12 * 60000), 'Consultado há 12 min');
  assert.equal(availabilityAgeLabel(1000000, 1000000 + 3 * 3600000), 'Consultado há 3 horas');
  assert.equal(availabilityAgeLabel(1000000, 1000000 + 49 * 3600000), 'Consultado há 2 dias');
});

test('new subscription service of mine is detected only against real previous data', () => {
  const before = {groups: {flatrate: ['Max'], rent: ['Prime Video']}};
  const after = {groups: {flatrate: ['Max', 'Prime Video']}};
  assert.deepEqual(newSubscriptionServices(before, after, ['prime video']), ['Prime Video']);
  assert.deepEqual(newSubscriptionServices(null, after, ['prime video']), []);
  assert.deepEqual(newSubscriptionServices(before, after, ['netflix']), []);
});

test('detail primary action is contextual per state, never inert', () => {
  assert.deepEqual(detailPrimaryAction(null, {type: 'movie'}),
    {kind: 'add', label: 'Quero assistir', icon: 'bookmark-line'});
  assert.deepEqual(detailPrimaryAction({status: 'watchlist'}, {type: 'movie'}),
    {kind: 'watched', label: 'Já assisti', icon: 'check-line'});
  assert.deepEqual(detailPrimaryAction({status: 'watchlist'}, {type: 'series'}),
    {kind: 'episodes', label: 'Ver episódios', icon: 'tv-line'});
  assert.deepEqual(detailPrimaryAction({status: 'watched'}, {type: 'movie'}),
    {kind: 'rate', label: 'Avaliar / Rever', icon: 'star-line'});
});

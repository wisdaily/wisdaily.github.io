import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { RUBRIQUES, enSecours, heureParis, secoursAttendu, themesDeSecours, tirageDuJour, verifierEdition } from '../docs/edition.mjs';
import { secoursServi } from '../scripts/veille.mjs';
import { secoursEnLigne } from '../supabase/functions/notifications/message.mjs';

const secours = { date: '2027-01-02', sections: [{ id: 'mot', titre: 'a', texte: 'b' }] };

test('le secours prend la place à 7 h 50 à Paris le lendemain, hiver comme été', () => {
  assert.ok(!secoursAttendu('2027-01-02', new Date('2027-01-03T06:49:00Z')));
  assert.ok(secoursAttendu('2027-01-02', new Date('2027-01-03T06:50:00Z')));
  assert.ok(!secoursAttendu('2027-07-02', new Date('2027-07-03T05:49:00Z')));
  assert.ok(secoursAttendu('2027-07-02', new Date('2027-07-03T05:50:00Z')));
  assert.ok(!secoursAttendu('2027-01-03', new Date('2027-01-03T20:00:00Z')));
});

test('la notification du matin suit la même règle que l’appli, et pas le surlendemain', () => {
  for (const m of ['2027-01-02T20:00:00Z', '2027-01-03T06:49:00Z', '2027-01-03T06:50:00Z', '2027-01-03T12:00:00Z']) {
    assert.equal(secoursEnLigne('2027-01-02', heureParis(new Date(m))), secoursAttendu('2027-01-02', new Date(m)), m);
  }
  assert.ok(!secoursEnLigne('2027-01-02', '2027-01-04 08:00'));
});

test('le secours est daté du lendemain de la dernière édition, même si la panne dure', () => {
  assert.deepEqual(enSecours({ ...secours, servi: 'x' }, '2027-01-31'), { date: '2027-02-01', secours: true, sections: secours.sections });
});

test('un secours vu par les lecteurs est repéré, et seulement celui-là', () => {
  const matin = new Date('2027-01-03T06:05:00Z'); // 7 h 05 à Paris
  const tard = new Date('2027-01-03T08:00:00Z');
  const servi = (...a) => secoursServi(secours, ...a)?.date ?? null;
  assert.equal(servi('2027-01-02', '2027-01-03', '2027-01-02', matin), null);
  assert.equal(servi('2027-01-02', '2027-01-03', '2027-01-02', tard), '2027-01-03'); // édition en retard
  assert.equal(servi('2027-01-02', '2027-01-03', '2027-01-03', tard), null); // déjà publiée à l'heure
  assert.equal(servi('2027-01-01', '2027-01-03', '2027-01-01', matin), '2027-01-02'); // un jour sauté
  assert.equal(secoursServi({ ...secours, servi: '2027-01-02' }, '2027-01-01', '2027-01-03', '2027-01-01', matin), null);
  assert.equal(secoursServi(null, '2027-01-01', '2027-01-03', '2027-01-01', matin), null);
});

test('les rubriques de secours : deux par famille, chaque jour', () => {
  for (let j = 1; j <= 28; j++) {
    const ids = themesDeSecours(`2027-02-${String(j).padStart(2, '0')}`);
    assert.equal(new Set(ids).size, 15);
    const familles = ids.slice(0, -1).map((id) => RUBRIQUES.find((r) => r.id === id).groupe);
    assert.equal(new Set(familles).size, 7);
  }
});

test('l’édition de secours prête est valide et remplit le fil', { skip: !existsSync(new URL('../docs/secours.json', import.meta.url)) }, () => {
  const s = JSON.parse(readFileSync(new URL('../docs/secours.json', import.meta.url), 'utf8'));
  assert.deepEqual(verifierEdition(s, themesDeSecours(s.date)), []);
  const { principaux } = tirageDuJour(enSecours(s, '2027-01-02'), RUBRIQUES.map((r) => r.id), 'x');
  assert.equal(principaux.length, 7);
});

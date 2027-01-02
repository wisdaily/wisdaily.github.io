import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { jourAvant, verifierEdition } from '../docs/edition.mjs';
import { ecrireCode, fusionner, lireCode, lireEtat, marquerLu, veilleRatee } from '../docs/memoire.mjs';
import { derniereAvant } from '../scripts/veille.mjs';

const texte = (date) => JSON.stringify({ date });

test('l’édition mise de côté est la plus récente d’avant la date, même avec des fichiers abîmés', () => {
  // Avant la rédaction, la veille est encore dans edition.json ; après, dans la dernière version publiée.
  assert.equal(derniereAvant('2027-01-03', [texte('2027-01-01'), texte('2027-01-02'), texte('2027-01-02')]).date, '2027-01-02');
  assert.equal(derniereAvant('2027-01-03', [texte('2027-01-01'), texte('2027-01-03'), texte('2027-01-02')]).date, '2027-01-02');
  // Relancée le même jour, la tâche ne remplace pas la veille par l'édition du jour.
  assert.equal(derniereAvant('2027-01-03', [texte('2027-01-02'), texte('2027-01-03'), texte('2027-01-03')]).date, '2027-01-02');
  assert.equal(derniereAvant('2027-01-03', ['', '{', '{}']), null);
});

test('l’édition gardée est valide', () => {
  const hier = JSON.parse(readFileSync(new URL('../docs/hier.json', import.meta.url), 'utf8'));
  const jour = JSON.parse(readFileSync(new URL('../docs/edition.json', import.meta.url), 'utf8'));
  assert.deepEqual(verifierEdition(hier), []);
  assert.ok(hier.date < jour.date);
});

test('la veille est ratée si elle n’a été ni lue, ni écartée, ni jouée', () => {
  assert.equal(jourAvant('2027-01-01'), '2026-12-31');
  assert.equal(jourAvant('2027-03-29'), '2027-03-28'); // changement d'heure
  const vide = lireEtat(null);
  assert.ok(veilleRatee(vide, '2027-01-01'));
  assert.ok(!veilleRatee(marquerLu(vide, '2027-01-01'), '2027-01-01'));
  assert.ok(!veilleRatee({ ...vide, scores: { '2027-01-01': 3 } }, '2027-01-01'));
});

test('les jours lus restent courts et suivent dans un transfert', async () => {
  let etat = lireEtat(null);
  for (let j = 1; j <= 9; j++) etat = marquerLu(etat, `2027-01-0${j}`);
  assert.deepEqual(etat.lus, ['2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09']);
  assert.equal(marquerLu(etat, '2027-01-09'), etat);
  assert.deepEqual(lireEtat(JSON.stringify({ lus: ['2027-01-09', 3, 'x'] })).lus, ['2027-01-09']);
  const recu = await lireCode(await ecrireCode(etat));
  assert.deepEqual(fusionner(marquerLu(lireEtat(null), '2027-01-10'), recu).lus, ['2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10']);
});

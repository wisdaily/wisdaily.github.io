// Garde l'édition de la veille dans docs/hier.json, pour la note « Tu as raté les infos d'hier ? ».
// Lancé par du-jour.mjs, avant la rédaction, puis par verifier.mjs : l'ordre et les oublis n'y changent rien.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const racine = new URL('../', import.meta.url);

// La plus récente des éditions d'avant cette date, ou null.
export const derniereAvant = (date, textes) =>
  textes
    .map((texte) => {
      try {
        return { texte, date: JSON.parse(texte).date };
      } catch {
        return null; // fichier absent ou en cours d'écriture
      }
    })
    .filter((e) => typeof e?.date === 'string' && e.date < date)
    .sort((a, b) => b.date.localeCompare(a.date))[0] ?? null;

const lire = (f) => (existsSync(new URL(f, racine)) ? readFileSync(new URL(f, racine), 'utf8') : '');
const publiee = () => {
  try {
    return execFileSync('git', ['show', 'HEAD:docs/edition.json'], { cwd: fileURLToPath(racine), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return '';
  }
};

export function garderVeille(date) {
  const actuelle = lire('docs/hier.json');
  const veille = derniereAvant(date, [actuelle, lire('docs/edition.json'), publiee()]);
  if (!veille || veille.texte === actuelle) return;
  writeFileSync(new URL('docs/hier.json', racine), veille.texte);
  console.log(`docs/hier.json garde l'édition du ${veille.date} : à publier avec l'édition du jour.`);
}

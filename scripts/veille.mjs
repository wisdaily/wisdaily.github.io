// Garde l'édition de la veille dans docs/hier.json, pour la note « Tu as raté les infos d'hier ? »,
// et note quand l'édition de secours a servi, pour qu'elle soit renouvelée.
// Lancé par du-jour.mjs, avant la rédaction, puis par verifier.mjs : l'ordre et les oublis n'y changent rien.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { enSecours, jourApres, secoursAttendu } from '../docs/edition.mjs';

const racine = new URL('../', import.meta.url);
const SECOURS = 'docs/secours.json';

const analyser = (texte) => {
  try {
    return JSON.parse(texte);
  } catch {
    return null; // fichier absent ou en cours d'écriture
  }
};

// La plus récente des éditions d'avant cette date, ou null.
export const derniereAvant = (date, textes) =>
  textes
    .map((texte) => ({ texte, date: analyser(texte)?.date }))
    .filter((e) => typeof e.date === 'string' && e.date < date)
    .sort((a, b) => b.date.localeCompare(a.date))[0] ?? null;

const lire = (f) => (existsSync(new URL(f, racine)) ? readFileSync(new URL(f, racine), 'utf8') : '');
const ecrire = (f, contenu) => writeFileSync(new URL(f, racine), contenu);
const enTexte = (o) => `${JSON.stringify(o, null, 2)}\n`;
const publiee = () => {
  try {
    return execFileSync('git', ['show', 'HEAD:docs/edition.json'], { cwd: fileURLToPath(racine), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return '';
  }
};

export const datePubliee = () => analyser(publiee())?.date;
export const secoursAFaire = () => {
  const secours = analyser(lire(SECOURS));
  return !secours || Boolean(secours.servi);
};

// L'édition de secours montrée aux lecteurs depuis la dernière édition, ou null.
// « derniere » est la dernière édition d'avant « date » ; « publieeLe », celle qui est en ligne.
export function secoursServi(secours, derniere, date, publieeLe, maintenant) {
  if (!secours || secours.servi || !derniere) return null;
  const joursManques = jourApres(derniere) < date;
  // Édition du jour pas encore en ligne alors que l'heure du secours est passée : il s'affiche en ce moment.
  const enRetard = publieeLe === derniere && secoursAttendu(derniere, maintenant);
  return joursManques || enRetard ? enSecours(secours, derniere) : null;
}

export function garderVeille(date, maintenant = new Date()) {
  const actuelle = lire('docs/hier.json');
  const veille = derniereAvant(date, [actuelle, lire('docs/edition.json'), publiee()]);
  if (!veille) return;
  let texte = veille.texte;
  const secours = analyser(lire(SECOURS));
  const servi = secoursServi(secours, veille.date, date, datePubliee(), maintenant);
  if (servi) {
    if (servi.date < date) texte = enTexte(servi); // la veille, les lecteurs ont eu le secours
    ecrire(SECOURS, enTexte({ ...secours, servi: servi.date }));
    console.log(`docs/secours.json a servi le ${servi.date} : il sera à renouveler après la publication (node scripts/secours.mjs).`);
  }
  if (texte === actuelle) return;
  ecrire('docs/hier.json', texte);
  console.log(`docs/hier.json garde l'édition du ${analyser(texte).date} : à publier avec l'édition du jour.`);
}

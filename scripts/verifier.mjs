// Usage : node scripts/verifier.mjs [--du-jour | --secours] [chemin/edition.json]
// --du-jour exige exactement les rubriques données par scripts/du-jour.mjs pour la date de l'édition.
// --secours vérifie docs/secours.json, avec les rubriques données par scripts/secours.mjs.
import { readFileSync } from 'node:fs';
import { lireSuivis, themesDeSecours, themesDuJour, verifierEdition } from '../docs/edition.mjs';
import { garderVeille } from './veille.mjs';

const args = process.argv.slice(2);
const autre = args.find((a) => !a.startsWith('--'));
const secours = args.includes('--secours');
const chemin = autre ?? new URL(secours ? '../docs/secours.json' : '../docs/edition.json', import.meta.url);
const edition = JSON.parse(readFileSync(chemin, 'utf8'));
const suivis = () => lireSuivis(readFileSync(new URL('../themes-suivis.md', import.meta.url), 'utf8'));
const erreurs = verifierEdition(edition, secours ? themesDeSecours(edition.date) : args.includes('--du-jour') ? themesDuJour(suivis(), edition.date) : undefined);

if (erreurs.length) {
  console.error(erreurs.join('\n'));
  process.exit(1);
}
if (!autre && !secours) garderVeille(edition.date);
console.log('Édition valide.');

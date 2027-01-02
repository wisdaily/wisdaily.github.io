// Usage : node scripts/secours.mjs
// Dit si l'édition de secours est à rédiger (absente, ou déjà servie), et avec quelles rubriques.
import { RUBRIQUES, heureParis, themesDeSecours } from '../docs/edition.mjs';
import { secoursAFaire } from './veille.mjs';

if (!secoursAFaire()) {
  console.log('Édition de secours prête : rien à faire.');
} else {
  const date = heureParis().slice(0, 10);
  console.log(`Édition de secours à rédiger dans docs/secours.json, avec "date": "${date}" :`);
  for (const id of themesDeSecours(date)) {
    const { nom, groupe } = RUBRIQUES.find((r) => r.id === id);
    console.log(`- ${id} (${groupe} : ${nom})`);
  }
}

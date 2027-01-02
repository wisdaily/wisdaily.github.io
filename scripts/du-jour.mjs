// Usage : node scripts/du-jour.mjs [AAAA-MM-JJ]
// Affiche les rubriques à rédiger : deux par famille de thèmes, plus la question. Met aussi de côté l'édition de la veille.
import { readFileSync } from 'node:fs';
import { RUBRIQUES, lireSuivis, themesDuJour } from '../docs/edition.mjs';
import { garderVeille } from './veille.mjs';

const date = process.argv[2] ?? new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
const suivis = lireSuivis(readFileSync(new URL('../themes-suivis.md', import.meta.url), 'utf8'));

if (!process.argv[2]) garderVeille(date);
console.log(`Rubriques du ${date} :`);
for (const id of themesDuJour(suivis, date)) {
  const { nom, groupe } = RUBRIQUES.find((r) => r.id === id);
  console.log(`- ${id} (${groupe} : ${nom})`);
}

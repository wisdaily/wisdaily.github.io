// Likes, rappels et thèmes suivis. Tout reste sur l'appareil, sauf pendant un transfert ; ces fonctions ne touchent pas à la page.
import { profilValide } from './base.mjs';
import { RUBRIQUES } from './edition.mjs';
import { lireNotifs } from './notifs.mjs';
import { lireScores, partieValide } from './quiz.mjs';

export const DELAI_RAPPEL = 2; // jours avant qu'un like revienne
export const RAPPELS_MAX = 2;

const connus = new Set(RUBRIQUES.map((r) => r.id));

// Tout est coché au départ : avec deux thèmes par famille et par jour, en cacher viderait des familles.
export const themesParDefaut = () => RUBRIQUES.map((r) => r.id);

// Pour les listes à cocher : « Économie » se range à E, pas après Z.
export const parOrdreAlphabetique = () => [...RUBRIQUES].sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));

// Familles de thèmes, elles aussi par ordre alphabétique.
export function parGroupes() {
  const groupes = new Map();
  for (const rubrique of parOrdreAlphabetique()) {
    if (!groupes.has(rubrique.groupe)) groupes.set(rubrique.groupe, []);
    groupes.get(rubrique.groupe).push(rubrique);
  }
  return [...groupes]
    .map(([nom, rubriques]) => ({ nom, rubriques }))
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
}

// Couleurs de page proposées ; « auto » suit le mode clair ou sombre du téléphone.
export const STYLES = [
  { id: 'auto', nom: 'Auto' },
  { id: 'creme', nom: 'Crème' },
  { id: 'rose', nom: 'Rose' },
  { id: 'menthe', nom: 'Menthe' },
  { id: 'ciel', nom: 'Ciel' },
  { id: 'sombre', nom: 'Sombre' },
];

// Lit ce qui est enregistré ; une donnée abîmée donne un état vide plutôt qu'une page cassée.
export function lireEtat(brut) {
  let d = null;
  try {
    d = JSON.parse(brut);
  } catch {
    /* rien d'enregistré ou illisible */
  }
  const likes = Array.isArray(d?.likes)
    ? d.likes.filter((l) => typeof l?.cle === 'string' && connus.has(l.rubrique) && typeof l.titre === 'string')
    : [];
  const themes = Array.isArray(d?.themes) ? d.themes.filter((t) => connus.has(t)) : [];
  const style = STYLES.some((s) => s.id === d?.style) ? d.style : 'auto';
  const langue = d?.langue === 'en' ? 'en' : 'fr';
  const graine = typeof d?.graine === 'string' ? d.graine : '';
  // La partie de quiz en cours et les points, quand il y en a.
  const quiz = partieValide(d?.quiz) ? d.quiz : null;
  const scores = lireScores(d?.scores);
  // L'inscription : nom, prénom et secret de l'appareil.
  const p = d?.profil;
  const profil = profilValide(p)
    ? { jeton: p.jeton, prenom: p.prenom, nom: p.nom, inscrit: p.inscrit === true, ...(typeof p.envoye === 'string' && { envoye: p.envoye }), ...(p.createur === true && { createur: true }) }
    : null;
  // Les notifications ne concernent que cet appareil : elles ne suivent pas dans un transfert.
  const notifs = lireNotifs(d?.notifs);
  const notifsProposees = d?.notifsProposees === true;
  // Les derniers jours lus (ou écartés), pour ne proposer l'édition d'hier qu'à qui l'a ratée.
  const lus = Array.isArray(d?.lus) ? d.lus.filter((j) => /^\d{4}-\d{2}-\d{2}$/.test(j)) : [];
  return { likes, themes: themes.length ? themes : null, style, langue, graine, ...(lus.length && { lus }), ...(quiz && { quiz }), ...(Object.keys(scores).length && { scores }), ...(profil && { profil }), ...(notifs && { notifs }), ...(notifsProposees && { notifsProposees }) };
}

export const jourAvant = (date) => new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

export const marquerLu = (etat, date) => (etat.lus?.includes(date) ? etat : { ...etat, lus: [...(etat.lus ?? []), date].sort().slice(-5) });

// Une partie de quiz jouée ce jour-là, même sur un autre appareil, vaut lecture.
export const veilleRatee = (etat, date) => !etat.lus?.includes(date) && etat.scores?.[date] === undefined;

// La date ne suffit pas : une édition relancée le même jour peut changer de sujet.
export const cle = (date, section) => `${date}|${section.id}|${section.titre}`;

export const estAime = (likes, date, section) => likes.some((l) => l.cle === cle(date, section));

export function basculerLike(likes, date, section, aujourdHui) {
  const k = cle(date, section);
  if (likes.some((l) => l.cle === k)) return likes.filter((l) => l.cle !== k);
  const { id, titre, texte, plus, source, en, quiz } = section;
  return [...likes, { cle: k, rubrique: id, titre, texte, ...(plus && { plus }), source, ...(en && { en }), ...(quiz && { quiz }), date, ajoute: aujourdHui }];
}

// Favoris regroupés dans l'ordre des rubriques, les plus récents d'abord.
export function parTheme(likes) {
  return RUBRIQUES.map((rubrique) => ({
    rubrique,
    likes: likes.filter((l) => l.rubrique === rubrique.id).reverse(),
  })).filter((g) => g.likes.length);
}

// Lien vers une info précise de l'édition du jour. Il ne dit rien de la personne qui partage.
export const lienPartage = (page, date, id) => `${page}?info=${date}.${id}`;

export function lirePartage(recherche) {
  const [, date, id] = /^(\d{4}-\d{2}-\d{2})\.([a-z-]+)$/.exec(new URLSearchParams(recherche).get('info') ?? '') ?? [];
  return connus.has(id) ? { date, id } : null;
}

// Le code court à taper (WIS et 5 caractères), remis en forme ; null si ce n'en est pas un.
// Les majuscules comptent, sauf dans « WIS » que les claviers changent parfois.
export function codeCourt(saisie) {
  const [, fin] = /^WIS([A-Za-z0-9]{5})$/i.exec(saisie.replace(/\s/g, '')) ?? [];
  return fin ? `WIS${fin}` : null;
}

// Contenu d'un transfert : réglages et favoris compressés. La base le garde 24 h derrière un code court.
const passer = async (octets, flux) =>
  new Uint8Array(await new Response(new Blob([octets]).stream().pipeThrough(flux)).arrayBuffer());

export async function ecrireCode({ likes, themes, style, langue, graine, scores, profil, lus }) {
  // Les points suivent ; la partie en cours, trop longue, reste sur l'appareil.
  const donnees = new TextEncoder().encode(JSON.stringify({ likes, themes, style, langue, graine, scores, profil, lus }));
  let binaire = '';
  for (const o of await passer(donnees, new CompressionStream('deflate-raw'))) binaire += String.fromCharCode(o);
  return `GK1.${btoa(binaire).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')}`;
}

// Rend null pour un code abîmé ou incomplet. Les messageries coupent parfois les lignes : on les recolle.
export async function lireCode(saisie) {
  const [, corps] = /^GK1\.([A-Za-z0-9_-]+)$/.exec(saisie.replace(/\s/g, '')) ?? [];
  if (!corps) return null;
  try {
    const binaire = atob(corps.replaceAll('-', '+').replaceAll('_', '/'));
    const octets = Uint8Array.from(binaire, (c) => c.charCodeAt(0));
    const texte = new TextDecoder().decode(await passer(octets, new DecompressionStream('deflate-raw')));
    return Array.isArray(JSON.parse(texte)?.likes) ? lireEtat(texte) : null;
  } catch {
    return null;
  }
}

// Les réglages reçus remplacent ceux de l'appareil ; les favoris s'ajoutent, aucun n'est perdu.
export function fusionner(actuel, recu) {
  const deja = new Set(actuel.likes.map((l) => l.cle));
  const likes = [...actuel.likes, ...recu.likes.filter((l) => !deja.has(l.cle))];
  likes.sort((a, b) => String(a.ajoute).localeCompare(String(b.ajoute)));
  // Pour un même jour, les points de cet appareil l'emportent : on ne rejoue pas en important.
  const scores = { ...recu.scores, ...actuel.scores };
  const lus = [...new Set([...(recu.lus ?? []), ...(actuel.lus ?? [])])].sort().slice(-5);
  return { ...recu, likes, graine: recu.graine || actuel.graine, ...(lus.length && { lus }), ...(actuel.quiz && { quiz: actuel.quiz }), ...(actuel.notifs && { notifs: actuel.notifs }), ...(actuel.notifsProposees && { notifsProposees: true }), ...(!recu.profil && actuel.profil && { profil: actuel.profil }), ...(Object.keys(scores).length && { scores }) };
}

const numeroDuJour = (iso) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);

// Quelques likes assez anciens, qui tournent d'un jour à l'autre.
export function aRevoir(likes, aujourdHui) {
  const jour = numeroDuJour(aujourdHui);
  const mûrs = likes.filter((l) => jour - numeroDuJour(l.ajoute) >= DELAI_RAPPEL);
  const n = Math.min(RAPPELS_MAX, mûrs.length);
  return Array.from({ length: n }, (_, i) => mûrs[(jour * RAPPELS_MAX + i) % mûrs.length]);
}

// Texte à copier dans gouts.md pour orienter les prochaines éditions.
export function resumeGouts(likes) {
  const lignes = parTheme(likes).map(
    ({ rubrique, likes: l }) => `- ${rubrique.nom} : ${l.slice(0, 8).map((x) => x.titre).join(' ; ')}`,
  );
  return lignes.length ? `# Ce que j'ai aimé\n\n${lignes.join('\n')}\n` : '';
}

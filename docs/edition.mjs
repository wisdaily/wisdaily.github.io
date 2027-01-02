// Règles d'une édition, partagées par la page et par la vérification en ligne de commande.

// L'ordre ici est celui de la page du jour ; « groupe » sert à les cocher par famille.
export const RUBRIQUES = [
  ...[
    ['monde', 'Monde', '🌍', 'Actualité'],
    ['politique', 'Politique', '🏛️', 'Actualité'],
    ['tech', 'IT & IA', '🤖', 'Sciences & tech'],
    ['crypto', 'Crypto', '🪙', 'Économie & argent'],
    ['histoire', 'Histoire', '📜', 'Histoire & géographie'],
    ['citation', 'Citation', '💬', 'Réflexion'],
    ['livre', 'Livres', '📖', 'Culture & arts'],
    ['sport', 'Sport', '🏅', 'Actualité'],
    ['faits-divers', 'Fait divers', '🔎', 'Actualité'],
  ].map(([id, nom, emoji, groupe]) => ({ id, nom, emoji, groupe })),
  ...[
    ['societe', 'Société', '👥', 'Actualité'],
    ['economie', 'Économie', '💶', 'Économie & argent'],
    ['entreprises', 'Entreprises', '🏢', 'Économie & argent'],
    ['bourse', 'Bourse', '📈', 'Économie & argent'],
    ['immobilier', 'Immobilier', '🏠', 'Économie & argent'],
    ['sciences', 'Sciences', '🔬', 'Sciences & tech'],
    ['astronomie', 'Espace', '🔭', 'Sciences & tech'],
    ['sante', 'Santé', '🩺', 'Sciences & tech'],
    ['inventions', 'Inventions', '💡', 'Sciences & tech'],
    ['climat', 'Climat', '🌱', 'Sciences & tech'],
    ['nature', 'Nature & animaux', '🐾', 'Sciences & tech'],
    ['geographie', 'Géographie', '🗺️', 'Histoire & géographie'],
    ['archeologie', 'Archéologie', '🏺', 'Histoire & géographie'],
    ['mythologie', 'Mythes & religions', '🐉', 'Histoire & géographie'],
    ['art', 'Art & patrimoine', '🎨', 'Culture & arts'],
    ['cinema', 'Cinéma', '🎬', 'Culture & arts'],
    ['series', 'Séries & télé', '📺', 'Culture & arts'],
    ['musique', 'Musique', '🎵', 'Culture & arts'],
    ['jeux-video', 'Jeux vidéo', '🎮', 'Culture & arts'],
    ['mot', 'Mots & expressions', '🗣️', 'Culture & arts'],
    ['philosophie', 'Philosophie', '🦉', 'Réflexion'],
    ['psychologie', 'Psychologie', '🧠', 'Réflexion'],
    ['nourriture', 'Gastronomie', '🍽️', 'Art de vivre'],
    ['mode', 'Mode', '👗', 'Art de vivre'],
    ['voyage', 'Voyage', '🏝️', 'Art de vivre'],
    ['automobile', 'Automobile', '🚗', 'Art de vivre'],
    ['bien-etre', 'Bien-être', '🧘', 'Art de vivre'],
  ].map(([id, nom, emoji, groupe]) => ({ id, nom, emoji, groupe })),
  { id: 'question', nom: 'Question à te poser', emoji: '🤔', groupe: 'Réflexion' },
];

export const TEXTE_MAX = 320;
export const PLUS_MAX = 600;
export const QUESTION_MAX = 160;
export const CHOIX_MAX = 60;
const SANS_SOURCE = new Set(['question']);

const rempli = (v) => typeof v === 'string' && v.trim() !== '';

export function lienSur(url) {
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

export const BONUS_PAR_JOUR = 3;
export const FAMILLE_TOUJOURS_EN_BONUS = 'Réflexion';
export const QUESTIONS_PAR_JOUR = 5;

// Les rubriques à rédiger : deux par famille, plus la question.
// La première tourne entre les thèmes suivis, la seconde entre les autres thèmes de la famille :
// les thèmes suivis ont toujours leur sujet, et tous les thèmes finissent par passer.
export function themesDuJour(suivis, date) {
  const jour = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  const rubriques = RUBRIQUES.filter((r) => r.id !== 'question');
  const paires = [...new Set(rubriques.map((r) => r.groupe))].flatMap((famille) => {
    const ids = rubriques.filter((r) => r.groupe === famille).map((r) => r.id);
    const suivisIci = ids.filter((id) => suivis.includes(id));
    const candidats = suivisIci.length ? suivisIci : ids;
    const premier = candidats[jour % candidats.length];
    const nonSuivis = ids.filter((id) => id !== premier && !suivis.includes(id));
    const reste = nonSuivis.length ? nonSuivis : ids.filter((id) => id !== premier);
    return [premier, reste[jour % reste.length]];
  });
  return [...paires, 'question'];
}

// L'édition de secours ne parle que de choses qui ne périment pas : voici où en trouver, famille par famille.
const DURABLES = [
  ['sport', 'faits-divers', 'societe'],
  ['sciences', 'astronomie', 'inventions', 'nature'],
  ['economie', 'entreprises'],
  ['histoire', 'geographie', 'archeologie', 'mythologie'],
  ['mot', 'livre', 'art', 'cinema', 'musique'],
  ['citation', 'philosophie', 'psychologie'],
  ['nourriture', 'voyage', 'automobile', 'mode'],
];
export function themesDeSecours(date) {
  const jour = Math.floor(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
  return [...DURABLES.flatMap((ids) => [ids[jour % ids.length], ids[(jour + 1) % ids.length]]), 'question'];
}

const decaler = (date, jours) => new Date(Date.parse(`${date}T00:00:00Z`) + jours * 86_400_000).toISOString().slice(0, 10);
export const jourAvant = (date) => decaler(date, -1);
export const jourApres = (date) => decaler(date, 1);

// À partir de cette heure à Paris, si l'édition du matin manque, celle de secours prend sa place.
export const HEURE_SECOURS = '07:50';
export const heureParis = (maintenant = new Date()) => maintenant.toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).slice(0, 16);
export const secoursAttendu = (derniere, maintenant) => heureParis(maintenant) >= `${jourApres(derniere)} ${HEURE_SECOURS}`;

// Datée du lendemain de la dernière édition : si la panne dure, elle ne se fait pas passer pour du neuf chaque jour.
export const enSecours = ({ sections }, derniere) => ({ date: jourApres(derniere), secours: true, sections });

// Dans une citation ou un passage de livre, sépare les mots cités du reste, sans leurs guillemets.
// Ailleurs, les guillemets entourent un titre ou un mot : le texte reste tel quel.
export function separerCitations(id, texte) {
  if (id !== 'citation' && id !== 'livre') return [{ texte }];
  const morceaux = [];
  let fin = 0;
  for (const m of texte.matchAll(/«\s*([^«»]+?)\s*»|“([^“”]+)”|"([^"]+)"/g)) {
    if (m.index > fin) morceaux.push({ texte: texte.slice(fin, m.index) });
    morceaux.push({ texte: m[1] ?? m[2] ?? m[3], cite: true });
    fin = m.index + m[0].length;
  }
  if (fin < texte.length) morceaux.push({ texte: texte.slice(fin) });
  return morceaux;
}

// Une question à choix multiple : quatre réponses différentes, « reponse » désigne la bonne.
export const questionValide = (q) =>
  typeof q?.question === 'string' &&
  q.question.trim() !== '' &&
  Array.isArray(q.choix) &&
  q.choix.length === 4 &&
  q.choix.every((c) => typeof c === 'string' && c.trim() !== '') &&
  new Set(q.choix).size === 4 &&
  Number.isInteger(q.reponse) &&
  q.reponse >= 0 &&
  q.reponse < 4;

const quizTropLong = (q) => q.question.length > QUESTION_MAX || q.choix.some((c) => c.length > CHOIX_MAX);

// Un nombre qui paraît aléatoire mais reste le même pour un même texte.
export function melange(texte) {
  let h = 2166136261;
  for (const c of texte) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

// Les sujets qui portent le quiz, dans un ordre commun à tous.
const rangCommun = (edition) => (a, b) => melange(`${edition.date}|${a.id}`) - melange(`${edition.date}|${b.id}`);
export const sujetsQuiz = (edition) => edition.sections.filter((s) => questionValide(s.quiz)).sort(rangCommun(edition));

const familleDe = (s) => RUBRIQUES.find((r) => r.id === s.id).groupe;
const unParFamille = (sections) => sections.filter((s, i) => sections.findIndex((x) => familleDe(x) === familleDe(s)) === i);

// Les sujets communs du jour : cinq familles, un sujet chacune. Le fil les montre d'abord,
// pour que le quiz porte sur des infos lues tout en restant le même pour tout le monde.
export const sujetsCommuns = (edition) => unParFamille(sujetsQuiz(edition)).slice(0, QUESTIONS_PAR_JOUR);

// Le tirage d'une personne : un sujet par famille parmi ses thèmes, puis des bonus dans ce qui reste.
// Un sujet commun passe devant l'autre sujet de sa famille.
// « graine » est propre à chaque appareil : le tirage diffère d'une personne à l'autre,
// mais ne bouge pas quand on recharge la page dans la journée.
export function tirageDuJour(edition, themes, graine) {
  const communs = sujetsCommuns(edition);
  const rang = (s) => melange(`${graine}|${edition.date}|${s.id}`);
  const possibles = edition.sections
    .filter((s) => s.id !== 'question' && themes.includes(s.id))
    .sort((a, b) => communs.includes(b) - communs.includes(a) || rang(a) - rang(b));
  const principaux = unParFamille(possibles);
  const restants = possibles.filter((s) => !principaux.includes(s));
  const reflexion = restants.find((s) => familleDe(s) === FAMILLE_TOUJOURS_EN_BONUS);
  const bonus = [...(reflexion ? [reflexion] : []), ...restants.filter((s) => s !== reflexion)].slice(0, BONUS_PAR_JOUR);
  const question = themes.includes('question') ? edition.sections.filter((s) => s.id === 'question') : [];
  return { principaux, bonus, question };
}

// Les identifiants listés dans themes-suivis.md, un par ligne commençant par « - ».
export const lireSuivis = (texte) => [...texte.matchAll(/^- (\S+)\s*$/gm)].map((m) => m[1]);

// « attendues » : les rubriques que l'édition doit contenir, ni plus ni moins.
export function verifierEdition(edition, attendues) {
  const erreurs = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(edition?.date ?? '')) erreurs.push('date absente ou mal formée (AAAA-MM-JJ)');
  const sections = Array.isArray(edition?.sections) ? edition.sections : [];
  const vues = new Set();
  for (const s of sections) {
    const id = s?.id;
    if (!RUBRIQUES.some((r) => r.id === id)) erreurs.push(`rubrique inconnue : ${id}`);
    if (vues.has(id)) erreurs.push(`rubrique en double : ${id}`);
    vues.add(id);
    if (!rempli(s?.titre)) erreurs.push(`${id} : titre vide`);
    if (!rempli(s?.texte)) erreurs.push(`${id} : texte vide`);
    else if (s.texte.length > TEXTE_MAX) erreurs.push(`${id} : texte trop long (${s.texte.length}/${TEXTE_MAX})`);
    if (!SANS_SOURCE.has(id) && !(rempli(s?.source?.nom) && lienSur(s?.source?.url))) {
      erreurs.push(`${id} : source https manquante`);
    }
    // « En savoir plus » : exigé pour l'édition du jour (sauf la question), vérifié dès qu'il est là.
    if (!SANS_SOURCE.has(id) && (attendues || s?.plus !== undefined || s?.en?.plus !== undefined)) {
      for (const [langue, plus] of [['', s?.plus], [' anglais', s?.en?.plus]]) {
        if (!rempli(plus)) erreurs.push(`${id} : « en savoir plus »${langue} manquant`);
        else if (plus.length > PLUS_MAX) erreurs.push(`${id} : « en savoir plus »${langue} trop long (${plus.length}/${PLUS_MAX})`);
      }
    }
    // Le quiz suit la même règle ; la version anglaise garde les réponses dans le même ordre.
    if (!SANS_SOURCE.has(id) && (attendues || s?.quiz !== undefined || s?.en?.quiz !== undefined)) {
      for (const [langue, quiz] of [['', s?.quiz], [' anglais', { ...s?.en?.quiz, reponse: s?.quiz?.reponse }]]) {
        if (!questionValide(quiz)) erreurs.push(`${id} : quiz${langue} manquant ou mal formé`);
        else if (quizTropLong(quiz)) erreurs.push(`${id} : quiz${langue} trop long (question ${QUESTION_MAX}, réponse ${CHOIX_MAX})`);
      }
    }
    // La traduction est exigée pour l'édition du jour, et vérifiée dès qu'elle est là.
    if (attendues || s?.en) {
      if (!rempli(s?.en?.titre) || !rempli(s?.en?.texte)) erreurs.push(`${id} : version anglaise manquante`);
      else if (s.en.texte.length > TEXTE_MAX) erreurs.push(`${id} : texte anglais trop long (${s.en.texte.length}/${TEXTE_MAX})`);
    }
  }
  for (const id of attendues ?? ['question']) if (!vues.has(id)) erreurs.push(`rubrique manquante : ${id}`);
  if (attendues) for (const id of vues) if (!attendues.includes(id)) erreurs.push(`rubrique en trop : ${id}`);
  return erreurs;
}

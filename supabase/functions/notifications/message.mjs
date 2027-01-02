// Le texte de la notification du matin. Sans rien à dire, rend null : pas de notification vide.
const TEXTES = {
  fr: {
    titre: 'Ton Wisdaily du matin',
    infos: '📰 Ton édition du jour est prête.',
    rang: (r, n, pts) => `n° ${r} sur ${n} (${pts} pts)`,
    groupe: 'Groupe',
    hier: '👥 Hier :',
    toi: 'toi',
    bienvenue: 'C’est activé ✓ À demain matin !',
    alerte: '⚠️ L’édition de ce matin n’est pas encore sortie : l’édition de secours prend le relais à 7 h 50. Ouvre Claude pour relancer la tâche du matin.',
  },
  en: {
    titre: 'Your morning Wisdaily',
    infos: '📰 Today’s edition is ready.',
    rang: (r, n, pts) => `#${r} of ${n} (${pts} pts)`,
    groupe: 'Group',
    hier: '👥 Yesterday:',
    toi: 'you',
    bienvenue: 'All set ✓ See you tomorrow morning!',
    alerte: '⚠️ This morning’s edition is not out yet: the backup edition takes over at 7:50. Open Claude to run the morning task again.',
  },
};
const GROUPES_MAX = 2;
const NOMS_MAX = 5;

export const bienvenue = (langue) => ({ titre: 'Wisdaily', corps: TEXTES[langue].bienvenue });

// À 7 h 50, l'appli remplace l'édition manquante par celle de secours : mêmes règles que secoursAttendu (docs/edition.mjs).
// « heure » : date et heure de Paris, « AAAA-MM-JJ HH:MM ».
export const secoursEnLigne = (derniere, heure) => {
  const lendemain = new Date(Date.parse(`${derniere}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  return heure.slice(0, 10) === lendemain && heure.slice(11) >= '07:50';
};

// Pour le créateur seulement. Son étiquette à part évite que la notification du matin la remplace.
export const alerte = (langue) => ({ titre: 'Wisdaily', corps: TEXTES[langue].alerte, tag: 'alerte' });

export function composer({ types, langue, groupes, prete }) {
  const t = TEXTES[langue];
  const lignes = [];
  if (types.includes('infos') && prete) lignes.push(t.infos);
  // Seul dans son groupe, il n'y a pas de classement à raconter.
  const aPlusieurs = groupes.filter((g) => g.membres.length > 1);
  if (types.includes('classement')) {
    for (const { code, membres } of aPlusieurs.slice(0, GROUPES_MAX)) {
      const { total } = membres.find((m) => m.moi);
      const rang = 1 + membres.filter((m) => m.total > total).length;
      lignes.push(`🏆 ${aPlusieurs.length > 1 ? `${t.groupe} ${code}` : 'Quiz'} : ${t.rang(rang, membres.length, total)}`);
    }
  }
  if (types.includes('recap')) {
    // Un pote présent dans deux groupes n'est cité qu'une fois.
    const joueurs = [...new Map(aPlusieurs.flatMap((g) => g.membres).map((m) => [m.id, m])).values()]
      .filter((m) => m.hier !== null)
      .sort((a, b) => b.hier - a.hier);
    if (joueurs.length) {
      const noms = joueurs.slice(0, NOMS_MAX).map((m) => `${m.moi ? t.toi : m.nom} ${m.hier}/${m.sur}`);
      if (joueurs.length > NOMS_MAX) noms.push(`+${joueurs.length - NOMS_MAX}`);
      lignes.push(`${t.hier} ${noms.join(', ')}`);
    }
  }
  return lignes.length ? { titre: t.titre, corps: lignes.join('\n') } : null;
}

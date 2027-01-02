import { NOM_MAX, appeler, nouveauProfil, renommer, synchroniser } from './base.mjs';
import { RUBRIQUES, enSecours, jourAvant, lienSur, secoursAttendu, separerCitations, tirageDuJour } from './edition.mjs';
import { LANGUES, STYLES_EN, TEXTES, langueAppareil, nomFamille, nomTheme, traduire } from './langue.mjs';
import { bonnes, preparerQuiz, repondre, reponsesCourtes, totalPoints } from './quiz.mjs';
import { HEURES, PAR_DEFAUT, TYPES, activer, couper, possibles } from './notifs.mjs';
import { STYLES, aRevoir, basculerLike, cle, codeCourt, ecrireCode, estAime, fusionner, lienPartage, lireCode, lireEtat, lirePartage, marquerLu, parGroupes, parTheme, resumeGouts, themesParDefaut, veilleRatee } from './memoire.mjs';

// Ancien nom de l'appli, gardé exprès : le changer effacerait les réglages déjà enregistrés.
const CLE = 'g-know';
const $ = (s) => document.querySelector(s);

const el = (balise, classe, texte) => {
  const n = document.createElement(balise);
  if (classe) n.className = classe;
  if (texte) n.textContent = texte;
  return n;
};

// Le texte d'une info ; les citations passent en italique entre “ ”.
const paragraphe = (classe, id, texte) => {
  const p = el('p', classe);
  p.append(...separerCitations(id, texte).map((m) => (m.cite ? el('em', '', `“${m.texte}”`) : m.texte)));
  return p;
};

const bouton = (classe, texte, action) => {
  const b = el('button', classe, texte);
  b.type = 'button';
  b.addEventListener('click', action);
  return b;
};

const lireStockage = () => {
  try {
    return localStorage.getItem(CLE);
  } catch {
    return null;
  }
};

// Le choix des thèmes n'est proposé qu'à la toute première visite, quand rien n'est encore enregistré.
let accueil = lireStockage() === null;
// La graine rend le tirage propre à cet appareil ; elle n'en sort jamais.
const avecGraine = (e) => (e.graine ? e : { ...e, graine: crypto.randomUUID() });
let etat = avecGraine(lireEtat(lireStockage()));
if (accueil) etat = { ...etat, langue: langueAppareil(navigator.language) };
let edition = null;
// L'édition de la veille, affichée dans le même fil sous la vue « hier ».
let hier = null;
// L'info désignée par un lien partagé, s'il y en a une.
const partage = lirePartage(location.search);
// Le code d'un groupe, quand on arrive par une invitation.
let groupeRecu = /^[A-Za-z0-9]{6}$/.exec(new URLSearchParams(location.search).get('groupe') ?? '')?.[0].toUpperCase() ?? '';
let vue = groupeRecu ? 'quiz' : (history.state?.onglet ?? 'jour');

const t = (nom) => TEXTES[etat.langue][nom];
const theme = (rubrique) => nomTheme(rubrique, etat.langue);
const groupe = (nom) => nomFamille(nom, etat.langue);

function enregistrer() {
  try {
    localStorage.setItem(CLE, JSON.stringify(etat));
    return true;
  } catch (erreur) {
    console.warn('Impossible d’enregistrer', erreur);
    $('#avis').textContent = t('stockage');
    return false;
  }
}

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const aujourdHui = () => iso(new Date());
const jour = (date, options) => {
  const texte = new Date(`${date}T12:00:00`).toLocaleDateString(t('locale'), options);
  // En français, le premier du mois s'écrit « 1er ».
  return etat.langue === 'en' ? texte : texte.replace(/(^|\s)1(?=\s)/, '$11er');
};

// Les envois à la base se suivent, pour ne pas inscrire deux fois. Sans réseau, on réessaiera.
let file = Promise.resolve();
function synchro() {
  file = file
    .then(async () => {
      const avant = etat.profil;
      if (!avant) return false;
      const apres = await synchroniser(avant, etat.quiz);
      // Pendant l'attente, le profil a pu changer (transfert, suppression).
      if (etat.profil?.jeton !== avant.jeton) return false;
      if (!apres) {
        oublierProfil();
        return false;
      }
      // Le nom a pu être corrigé entre-temps : on ne reprend que l'avancement des envois.
      etat = { ...etat, profil: { ...apres, prenom: etat.profil.prenom, nom: etat.profil.nom } };
      enregistrer();
      return true;
    })
    .catch((erreur) => {
      console.warn('Base injoignable', erreur);
      return false;
    });
  return file;
}

// Le créateur a un onglet de plus. Ce repère ne fait qu'afficher le bouton : c'est la base qui protège les chiffres.
function verifierCreateur() {
  file = file
    .then(async () => {
      const { jeton, inscrit, createur = false } = etat.profil ?? {};
      if (!inscrit) return;
      const oui = (await appeler('est_createur', { p_jeton: jeton })) === true;
      if (etat.profil?.jeton !== jeton || oui === createur) return;
      etat = { ...etat, profil: { ...etat.profil, createur: oui } };
      enregistrer();
      if (vue === 'admin') montrer('jour');
      else montrerOngletAdmin();
    })
    .catch((erreur) => console.warn('Base injoignable', erreur));
  return file;
}

const boutonAdmin = $('#onglets [data-vue="admin"]');
function montrerOngletAdmin() {
  boutonAdmin.hidden = !etat.profil?.createur;
  if (boutonAdmin.hidden) $('#admin').replaceChildren();
}

async function afficherAdmin() {
  const page = $('#admin');
  if (!page.children.length) page.append(el('p', 'vide', 'Chargement…'));
  try {
    const [{ dessinerAdmin }, donnees] = await Promise.all([import('./admin.mjs'), appeler('tableau_de_bord', { p_jeton: etat.profil.jeton })]);
    if (!donnees) return verifierCreateur();
    if (etat.profil?.createur) dessinerAdmin(page, { ...donnees, recu: Date.now() }, { el, bouton, recharger: afficherAdmin });
  } catch (erreur) {
    console.warn('Chiffres indisponibles', erreur);
    page.querySelector('.panne')?.remove();
    const panne = el('p', 'vide panne', `${t('reseau')} `);
    panne.append(bouton('discret', 'Réessayer', afficherAdmin));
    if (page.querySelector('.tuiles')) page.prepend(panne);
    else page.replaceChildren(panne);
  }
}

function oublierProfil() {
  const { profil, notifs, notifsProposees, ...reste } = etat;
  if (notifs) couper().catch((erreur) => console.warn('Désabonnement impossible', erreur));
  etat = reste;
  groupes = null;
  enregistrer();
  montrer('jour');
}

// Une ligne « libellé et champ », pour le prénom et le nom.
function champNom(libelle, complement, valeur = '') {
  const etiquette = el('label', 'champ', libelle);
  const saisie = el('input');
  saisie.type = 'text';
  saisie.required = true;
  saisie.maxLength = NOM_MAX;
  saisie.autocomplete = complement;
  saisie.value = valeur;
  etiquette.append(saisie);
  return { etiquette, saisie };
}

// Première ouverture : on demande le prénom et le nom avant d'aller plus loin.
function afficherInscription() {
  for (const s of ['#onglets', '#sommaire', '#quiz', '#favoris', '#reglages', '#admin', '#fin']) $(s).hidden = true;
  const page = $('#page');
  page.hidden = false;
  if (page.querySelector('.inscription')) return; // déjà à l'écran : on garde ce qui est tapé

  const formulaire = el('form', 'bloc inscription');
  const champ = (libelle, complement) => {
    const { etiquette, saisie } = champNom(libelle, complement);
    formulaire.append(etiquette);
    return saisie;
  };
  formulaire.append(el('h2', '', t('bienvenue')), el('p', '', t('inscriptionAide')));
  const prenom = champ(t('prenom'), 'given-name');
  const nom = champ(t('nomFamille'), 'family-name');
  const dejaUnCode = el('details');
  dejaUnCode.append(el('summary', '', t('codeDeja')), saisieCode());
  formulaire.append(el('p', 'vide', t('donnees')), ...(notifsAProposer() ? [el('p', 'annonce', t('notifsAnnonce'))] : []), el('button', 'principal', t('continuer')), dejaUnCode);
  formulaire.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!prenom.value.trim() || !nom.value.trim()) return;
    // Qui arrive aujourd'hui n'a pas raté hier.
    etat = { ...marquerLu(etat, jourAvant(aujourdHui())), profil: nouveauProfil(prenom.value, nom.value) };
    if (notifsAProposer()) demanderNotifs();
    enregistrer();
    montrer(groupeRecu ? 'quiz' : 'jour');
    if (groupeRecu) annoncer(t('invitationRecue'));
    synchro();
  });
  page.replaceChildren(formulaire, ...(dejaInstallee() ? [] : [astuceInstallation()]));
}

// Le classement des groupes, gardé pour ne pas vider l'écran à chaque réponse.
let groupes = null;
let zoneGroupes = null;

const chargerGroupes = async () => {
  groupes = await appeler('mes_groupes', { p_jeton: etat.profil.jeton, p_jour: edition.date });
  dessinerGroupes();
};

const sansReseau = (erreur) => {
  console.warn('Groupes indisponibles', erreur);
  if (zoneGroupes) zoneGroupes.message.textContent = t('reseau');
};

async function actualiserGroupes() {
  if (!edition) return;
  try {
    if (!(await synchro())) throw new Error('base injoignable');
    await chargerGroupes();
  } catch (erreur) {
    sansReseau(erreur);
  }
}

// Une action sur un groupe, puis le classement à jour. Rend null si elle a échoué.
async function agir(fonction, parametres = {}) {
  zoneGroupes.message.textContent = '';
  try {
    if (!(await synchro())) throw new Error('base injoignable');
    const retour = await appeler(fonction, { p_jeton: etat.profil.jeton, ...parametres });
    await chargerGroupes();
    return retour ?? true;
  } catch (erreur) {
    sansReseau(erreur);
    return null;
  }
}

function boutonInviter(code) {
  const b = bouton('puce', t('inviter'), async () => {
    const url = `${new URL('./', location.href).href}?groupe=${code}`;
    const message = `${t('invitation')} ${code}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Wisdaily', text: message, url });
        return;
      }
      await navigator.clipboard.writeText(`${message}\n${url}`);
      b.textContent = t('copie');
    } catch (erreur) {
      if (erreur.name !== 'AbortError') b.textContent = t('partageImpossible');
    }
  });
  return b;
}

function dessinerGroupes() {
  if (!zoneGroupes) return;
  const { liste } = zoneGroupes;
  liste.replaceChildren();
  for (const groupeDeJeu of groupes ?? []) {
    const quitter = bouton('discret', t('quitter'), () => {
      if (confirm(t('quitterSur'))) agir('quitter_groupe', { p_code: groupeDeJeu.code });
    });
    const tete = el('div', 'tete');
    tete.append(el('h3', '', `${t('groupe')} ${groupeDeJeu.code}`), quitter, boutonInviter(groupeDeJeu.code));
    const colonnes = el('div', 'rang vide');
    colonnes.append(el('span'), el('span'), el('span', '', t('colonneJour')), el('span', '', t('colonneTotal')));
    const rangs = el('ol', 'classement');
    groupeDeJeu.membres.forEach((membre, i) => {
      const ligne = el('li', membre.moi ? 'rang moi' : 'rang');
      const place = (membre.total > 0 && ['🥇', '🥈', '🥉'][i]) || String(i + 1);
      ligne.append(el('span', 'vide', place), el('span', 'nom', membre.nom), el('span', 'vide', membre.jour === null ? '–' : `+${membre.jour}`), el('strong', '', String(membre.total)));
      rangs.append(ligne);
    });
    const carteGroupe = el('div', 'groupe');
    carteGroupe.append(tete, colonnes, rangs);
    liste.append(carteGroupe);
  }
  zoneGroupes.aide.hidden = Boolean(groupes?.length);
}

function blocGroupes() {
  const bloc = el('section', 'bloc groupes');
  const liste = el('div');
  const message = el('p', 'message');
  message.setAttribute('role', 'status');
  const aide = el('p', 'vide', t('entrePotesAide'));
  zoneGroupes = { liste, message, aide };

  const formulaire = el('form', 'rejoindre');
  const code = el('input');
  code.type = 'text';
  code.maxLength = 8;
  code.autocapitalize = 'characters';
  code.spellcheck = false;
  code.placeholder = t('codeGroupe');
  code.setAttribute('aria-label', t('codeGroupe'));
  code.value = groupeRecu;
  formulaire.append(code, el('button', 'principal', t('rejoindre')));
  formulaire.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!code.value.trim()) return;
    const trouve = await agir('rejoindre_groupe', { p_code: code.value });
    if (trouve === false) zoneGroupes.message.textContent = t('groupeInconnu');
    else if (trouve) code.value = groupeRecu = '';
  });

  const tete = el('div', 'tete');
  tete.append(el('h2', '', t('entrePotes')), bouton('puce', `+ ${t('creerGroupe')}`, () => agir('creer_groupe')));
  bloc.append(tete, aide, liste, formulaire, message);
  dessinerGroupes();
  return bloc;
}

const rubriqueDe = (id) => RUBRIQUES.find((r) => r.id === id);
const themes = () => etat.themes ?? themesParDefaut();

const ICONE_PARTAGE =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3M7.5 7.5 12 3l4.5 4.5M5 12v8h14v-8"/></svg>';
// Le « + » encadré de « Sur l'écran d'accueil », comme dans le menu de l'iPhone.
const ICONE_AJOUTER =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/><path d="M12 8v8M8 12h8"/></svg>';

// Un texte d'aide où {partager} et {ajouter} deviennent les icônes à toucher.
function avecIcones(texte) {
  const p = el('p', 'avec-icones');
  for (const morceau of texte.split(/(\{partager\}|\{ajouter\})/)) {
    if (morceau === '{partager}' || morceau === '{ajouter}') {
      const icone = el('span', 'icone');
      icone.innerHTML = morceau === '{partager}' ? ICONE_PARTAGE : ICONE_AJOUTER;
      p.append(icone);
    } else p.append(morceau);
  }
  return p;
}

// Ouvre le menu de partage du téléphone ; ailleurs, copie le message.
function boutonPartager(section, date, titre, texte) {
  const libelle = el('span', '', t('partager'));
  const b = bouton('partager', '', async () => {
    const page = new URL('./', location.href).href;
    // Une info d'un autre jour n'est plus en ligne : le lien mène alors à la page du jour.
    const url = date === edition?.date ? lienPartage(page, date, section.id) : page;
    const message = `${rubriqueDe(section.id).emoji} ${titre}\n${texte}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'Wisdaily', text: message, url });
        return;
      }
      await navigator.clipboard.writeText(`${message}\n${url}`);
      libelle.textContent = t('copie');
    } catch (erreur) {
      if (erreur.name === 'AbortError') return; // menu refermé sans partager
      console.warn('Partage impossible', erreur);
      libelle.textContent = t('partageImpossible');
    }
    setTimeout(() => (libelle.textContent = t('partager')), 2000);
  });
  b.innerHTML = ICONE_PARTAGE;
  b.append(libelle);
  b.setAttribute('aria-label', `${t('partager')} : ${titre}`);
  return b;
}

function carte(section, date, etiquette) {
  const rubrique = rubriqueDe(section.id);
  const { titre, texte, plus } = traduire(section, etat.langue);
  const article = el('article', `carte ${rubrique.id}`);
  const coeur = bouton('coeur', '', () => {
    // Le like garde le texte français et sa traduction : il suit la langue choisie.
    etat = { ...etat, likes: basculerLike(etat.likes, date, section, aujourdHui()) };
    enregistrer();
    // Dans le fil du jour, on ne redessine pas tout pour garder la position de lecture.
    if (vue === 'favoris') afficherFavoris();
    else majCoeur();
  });
  const majCoeur = () => {
    const aime = estAime(etat.likes, date, section);
    coeur.textContent = aime ? '♥' : '♡';
    coeur.setAttribute('aria-pressed', String(aime));
    coeur.setAttribute('aria-label', `${aime ? t('retirer') : t('garder')} : ${titre}`);
  };
  majCoeur();
  // Le cœur partage la première ligne avec la rubrique ; le partage, avec « En savoir plus » qui contient aussi la source.
  const tete = el('div', 'entete');
  tete.append(el('p', 'rubrique', etiquette ?? `${rubrique.emoji} ${theme(rubrique)}`), coeur);
  const pied = el('div', 'pied');
  article.append(tete, el('h2', '', titre), paragraphe('', section.id, texte));
  const suite = el('details', 'suite');
  suite.append(el('summary', '', t('savoirPlus')));
  if (plus) suite.append(paragraphe('', section.id, plus));
  if (section.source && lienSur(section.source.url)) {
    const source = el('a', 'source', `${t('source')} ${section.source.nom}`);
    source.href = section.source.url;
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    suite.append(source);
  }
  if (suite.children.length > 1) pied.append(suite);
  article.append(pied);
  pied.append(boutonPartager(section, date, titre, texte));
  return article;
}

const commeSection = (like) => ({ id: like.rubrique, titre: like.titre, texte: like.texte, plus: like.plus, source: like.source, en: like.en, quiz: like.quiz });

// La veille n'est proposée qu'avec l'édition du jour : avant 7 h, « hier » ne voudrait rien dire.
const veille = () => (edition?.date === aujourdHui() && hier?.date === jourAvant(edition.date) ? hier : null);

const ouvrirHier = () => {
  etat = marquerLu(etat, hier.date);
  enregistrer();
  montrer('hier');
};

// Les infos d'une édition pour ce lecteur, rangées par famille ; les bonus puis la question suivent.
function filDe(publication) {
  const pour = (choisis) => tirageDuJour(publication, choisis, etat.graine);
  let { principaux, bonus, question } = pour(themes());
  // L'édition de secours n'a pas tous les thèmes : plutôt qu'un fil vide, on montre ce qu'elle a.
  if (publication.secours && !principaux.length) ({ principaux, bonus, question } = pour(RUBRIQUES.map((r) => r.id)));
  const ordre = parGroupes().flatMap((g) => g.rubriques.map((r) => r.id));
  principaux.sort((a, b) => ordre.indexOf(a.id) - ordre.indexOf(b.id));
  return { bonus, infos: [...principaux, ...bonus, ...question] };
}

function noteHier() {
  const note = el('div', 'rattrapage');
  const ouvrir = bouton('ouvrir', '', ouvrirHier);
  const texte = el('span');
  const [premiere] = filDe(hier).infos;
  texte.append(el('strong', '', t('hierRate')), ...(premiere ? [el('span', 'apercu', traduire(premiere, etat.langue).titre)] : []));
  const fleche = el('span', 'fleche', '›');
  fleche.setAttribute('aria-hidden', 'true');
  ouvrir.append(texte, fleche);
  const fermer = bouton('fermer', '×', () => {
    etat = marquerLu(etat, hier.date);
    enregistrer();
    note.remove();
  });
  fermer.setAttribute('aria-label', t('fermer'));
  note.append(ouvrir, fermer);
  return note;
}

function afficherHier() {
  const retour = bouton('retour-jour', '', () => montrer('jour'));
  retour.append(el('span', '', `‹ ${t('hierRetour')}`), el('span', '', t('hierTitre')));
  $('#page').replaceChildren(retour);
  $('#sommaire').replaceChildren();
  afficherFil(hier);
}

function afficherJour() {
  const page = $('#page');
  page.replaceChildren();
  $('#sommaire').replaceChildren();
  if (!edition) return;

  // L'info reçue par un lien passe en tête, même si ses thèmes ne sont pas cochés ; celles d'hier s'ouvrent encore.
  const origine = [edition, hier].find((e) => e && e.date === partage?.date);
  const recue = origine?.sections.find((s) => s.id === partage.id);
  if (recue) {
    const rubrique = rubriqueDe(recue.id);
    page.append(carte(recue, origine.date, `${t('partageeAvecToi')} · ${rubrique.emoji} ${theme(rubrique)}`));
  } else if (partage) {
    page.append(el('p', 'vide', t('partagePerime')));
  }
  if (!accueil && veille() && veilleRatee(etat, hier.date)) page.append(noteHier());
  if (!etat.lus?.includes(edition.date)) {
    etat = marquerLu(etat, edition.date);
    enregistrer();
  }

  if (accueil) {
    page.append(choixThemes(true));
    // Enregistré dès l'affichage : à la prochaine visite, on ne redemande pas.
    enregistrer();
  }

  afficherFil(edition, recue);

  // Ce qui est déjà dans l'édition affichée n'a pas besoin d'être rappelé.
  const duJour = new Set(edition.sections.map((s) => cle(edition.date, s)));
  const rappels = aRevoir(etat.likes.filter((l) => !duJour.has(l.cle)), aujourdHui());
  if (rappels.length) {
    page.append(el('h3', 'intertitre', t('souviens')));
    for (const like of rappels) {
      const rubrique = rubriqueDe(like.rubrique);
      page.append(carte(commeSection(like), like.date, `${rubrique.emoji} ${t('aimeLe')} ${jour(like.ajoute, { day: 'numeric', month: 'long' })}`));
    }
  }
}

function afficherFil(publication, recue) {
  const page = $('#page');
  const sommaire = $('#sommaire');
  const { bonus, infos } = filDe(publication);
  const visibles = infos.filter((s) => s !== recue);
  for (const s of visibles) {
    const rubrique = rubriqueDe(s.id);
    const enBonus = bonus.includes(s);
    // Un seul raccourci par famille, même si une édition en contient plusieurs sujets.
    const raccourci = rubrique.id === 'question' ? t('question') : enBonus ? t('bonus') : groupe(rubrique.groupe);
    if (![...sommaire.children].some((a) => a.textContent === raccourci)) {
      const lien = el('a', '', raccourci);
      lien.href = `#${rubrique.id}`;
      sommaire.append(lien);
    }
    const famille = enBonus ? t('bonus') : groupe(rubrique.groupe);
    const article = carte(s, publication.date, `${famille} · ${rubrique.emoji} ${theme(rubrique)}`);
    article.id = rubrique.id;
    page.append(article);
  }
  if (!visibles.length && !recue) page.append(el('p', 'vide', t('rien')));
}

// La question à laquelle on vient de répondre reste affichée jusqu'à « Question suivante ».
let revelee = null;

// Un « ? » ou un guillemet ne passe jamais seul à la ligne.
const insecable = (texte) => texte.replace(/ (?=[?!:;»])|(?<=«) /g, '\u00a0');

function afficherQuiz() {
  const page = $('#quiz');
  page.replaceChildren();
  if (!edition) return;
  const enCours = etat.quiz?.date === edition.date ? etat.quiz : null;
  const partie = enCours ?? { date: edition.date, questions: preparerQuiz(edition, etat.likes, etat.graine, themes()), reponses: [] };
  if (!partie.questions.length) {
    page.append(el('p', 'vide', t('pasDeQuiz')), blocGroupes());
    return;
  }
  const points = etat.scores?.[edition.date];
  const rang = revelee ?? partie.reponses.length;
  // Des points sans partie : elle a été jouée sur un autre appareil.
  if ((!enCours && points !== undefined) || rang >= partie.questions.length) {
    page.append(bilan(points ?? bonnes(partie), partie.questions.length), blocGroupes());
    return;
  }

  const question = partie.questions[rang];
  const vue_ = etat.langue === 'en' && question.en ? question.en : question;
  const rubrique = rubriqueDe(question.id);
  const donnee = partie.reponses[rang];
  const article = el('article', `carte ${rubrique.id}`);
  article.append(el('p', 'rubrique', `${rang + 1}/${partie.questions.length} · ${rubrique.emoji} ${theme(rubrique)}`), el('h2', '', insecable(vue_.question)));
  if (question.souvenir) article.append(el('p', 'vide', t('quizSouvenir')));

  const reponses = el('div', reponsesCourtes(vue_.choix) ? 'reponses courtes' : 'reponses');
  for (const i of question.ordre) {
    const b = bouton('reponse', insecable(vue_.choix[i]), () => {
      etat = repondre(etat, partie, i);
      revelee = rang;
      enregistrer();
      afficherQuiz();
      // Dernière réponse : le score part, et le classement se met à jour.
      if (etat.quiz.reponses.length === etat.quiz.questions.length) actualiserGroupes();
    });
    if (donnee !== undefined) {
      b.disabled = true;
      if (i === question.reponse) {
        b.classList.add('juste');
        b.append(' ✓');
      } else if (i === donnee) {
        b.classList.add('faux');
        b.append(' ✗');
      }
    }
    reponses.append(b);
  }
  article.append(reponses);

  if (donnee !== undefined) {
    const verdict = el('p', 'verdict', t(donnee === question.reponse ? 'bonneReponse' : 'rate'));
    verdict.setAttribute('role', 'status');
    const suite = bouton('principal', t(rang + 1 < partie.questions.length ? 'suivante' : 'voirScore'), () => {
      revelee = null;
      afficherQuiz();
      window.scrollTo({ top: 0, behavior: 'instant' });
    });
    article.append(verdict, paragraphe('rappel', question.id, vue_.texte), suite);
  }
  page.append(article, blocGroupes());
}

function bilan(points, sur) {
  const bloc = el('section', 'bloc bilan');
  const jours = Object.keys(etat.scores ?? {}).length;
  bloc.append(
    el('h2', '', t('tonScore')),
    el('p', 'score', `${points}/${sur}`),
    el('p', '', `${t('total')} : ${totalPoints(etat.scores)} · ${t('joursJoues')} : ${jours}`),
    el('p', 'vide', t('reviens')),
  );
  return bloc;
}

function afficherFavoris() {
  const page = $('#favoris');
  page.replaceChildren();
  const groupes = parTheme(etat.likes);
  if (!groupes.length) {
    page.append(el('p', 'vide', t('aucunFavori')));
    return;
  }
  for (const { rubrique, likes } of groupes) {
    page.append(el('h3', 'intertitre', `${rubrique.emoji} ${theme(rubrique)}`));
    for (const like of likes) {
      page.append(carte(commeSection(like), like.date, jour(like.date, { day: 'numeric', month: 'long', year: 'numeric' })));
    }
  }
}

const alphabetique = (nom) => (a, b) => nom(a).localeCompare(nom(b), etat.langue);

// Une famille : sa case coche tout, le bouton montre le détail.
function famille({ nom, rubriques }) {
  const bloc = el('div', 'famille');
  const tete = el('div', 'tete');
  const etiquette = el('label');
  const tout = el('input');
  tout.type = 'checkbox';
  etiquette.append(tout, groupe(nom));

  const liste = el('div', 'choix');
  liste.hidden = true;
  const cases = [...rubriques].sort(alphabetique(theme)).map((rubrique) => {
    const choix = el('label');
    const caseACocher = el('input');
    caseACocher.type = 'checkbox';
    caseACocher.value = rubrique.id;
    caseACocher.checked = themes().includes(rubrique.id);
    choix.append(caseACocher, `${rubrique.emoji} ${theme(rubrique)}`);
    liste.append(choix);
    return caseACocher;
  });

  const deplier = bouton('deplier', '', () => {
    liste.hidden = !liste.hidden;
    maj();
  });
  const maj = () => {
    const n = cases.filter((c) => c.checked).length;
    tout.checked = n === cases.length;
    tout.indeterminate = n > 0 && n < cases.length;
    deplier.textContent = `${n}/${cases.length} ${liste.hidden ? '▸' : '▾'}`;
    deplier.setAttribute('aria-expanded', String(!liste.hidden));
    deplier.setAttribute('aria-label', `${t('detail')} ${groupe(nom)} : ${n}/${cases.length}`);
  };
  tout.addEventListener('change', () => {
    for (const c of cases) c.checked = tout.checked;
    maj();
  });
  liste.addEventListener('change', maj);
  maj();

  tete.append(etiquette, deplier);
  bloc.append(tete, liste);
  return bloc;
}

// Zone où coller un code reçu d'un autre appareil.
function saisieCode() {
  const bloc = el('div', 'coller');
  const zone = el('textarea', 'saisie');
  zone.rows = 1;
  zone.spellcheck = false;
  zone.autocapitalize = 'off';
  zone.setAttribute('autocorrect', 'off');
  zone.placeholder = 'WIS…';
  zone.setAttribute('aria-label', t('codeColler'));
  const message = el('p', 'message');
  message.setAttribute('role', 'status');
  const importer = bouton('principal', t('codeImporter'), async () => {
    message.textContent = '';
    importer.disabled = true;
    let recu = null;
    try {
      const court = codeCourt(zone.value);
      // Les anciens codes, longs, contiennent tout : ils se lisent encore sans réseau.
      const contenu = court ? await appeler('recuperer_transfert', { p_code: court }) : zone.value;
      recu = contenu && (await lireCode(contenu));
    } catch (erreur) {
      console.warn('Transfert impossible', erreur);
      message.textContent = t('reseau');
      return;
    } finally {
      importer.disabled = false;
    }
    if (!recu) {
      message.textContent = t('codeInvalide');
      return;
    }
    etat = fusionner(etat, recu);
    accueil = false;
    if (!enregistrer()) return;
    appliquerStyle();
    appliquerLangue();
    montrer('jour');
    annoncer(t('codeImporte'));
    synchro().then(reprendreNotifs);
    verifierCreateur();
  });
  bloc.append(el('p', '', t('codeColler')), zone, importer, message);
  return bloc;
}

function annoncer(texte) {
  $('#avis').textContent = texte;
  setTimeout(() => {
    if ($('#avis').textContent === texte) $('#avis').textContent = '';
  }, 6000);
}

function choixTransfert(page) {
  let code = '';
  const affiche = el('p', 'code');
  const message = el('p', 'message');
  message.setAttribute('role', 'status');

  const generer = async () => {
    let contenu;
    try {
      contenu = await ecrireCode(etat);
    } catch (erreur) {
      console.warn('Code impossible', erreur);
      message.textContent = t('codeImpossible');
      return;
    }
    try {
      if (!(await synchro())) throw new Error('base injoignable');
      code = await appeler('deposer_transfert', { p_jeton: etat.profil.jeton, p_contenu: contenu });
      affiche.textContent = code;
      affiche.hidden = false;
      action.textContent = t('codeCopier');
      message.textContent = t('codeValable');
    } catch (erreur) {
      console.warn('Code impossible', erreur);
      message.textContent = t('reseau');
    }
  };
  // Un premier appui génère le code, le suivant le copie : Safari refuse de copier après une attente.
  const action = bouton('principal', t('codeGenerer'), async () => {
    if (code) {
      try {
        await navigator.clipboard.writeText(code);
        message.textContent = t('copie');
      } catch {
        message.textContent = t('selectionne');
      }
      return;
    }
    message.textContent = '';
    action.disabled = true;
    await generer();
    action.disabled = false;
  });
  const effacer = () => {
    code = '';
    affiche.hidden = true;
    action.textContent = t('codeGenerer');
  };
  effacer();
  // Un réglage changé ici doit se retrouver dans le code : on en demande un nouveau.
  page.onchange = (e) => {
    if (!e.target.closest('.coller')) {
      effacer();
      message.textContent = '';
    }
  };
  return volet(t('transfert'), el('p', '', t('transfertAide')), affiche, action, message, saisieCode());
}

function choixThemes(premiereFois) {
  const bloc = el('form', 'bloc');
  bloc.append(el('h2', '', premiereFois ? t('choisis') : t('mesThemes')));
  if (premiereFois) bloc.append(el('p', '', t('plusTard')));

  const liste = el('div', 'familles');
  liste.append(...parGroupes().sort(alphabetique((g) => groupe(g.nom))).map(famille));
  const message = el('p', 'message');
  message.setAttribute('role', 'status');
  // Le bouton et sa confirmation restent en bas de l'écran tant qu'on parcourt les thèmes.
  const barre = el('div', 'barre');
  barre.append(el('button', 'principal', premiereFois ? t('partir') : t('enregistrer')), message);
  bloc.append(el('p', 'vide', t('aide')), liste, barre);

  const garder = () => {
    const choisis = [...liste.querySelectorAll('.choix input:checked')].map((c) => c.value);
    if (!choisis.length) {
      message.textContent = t('unTheme');
      return false;
    }
    etat = { ...etat, themes: choisis };
    message.textContent = enregistrer() ? t('enregistre') : t('nonEnregistre');
    return true;
  };
  // Chaque case est enregistrée dès qu'on la touche, à l'accueil comme dans les réglages.
  liste.addEventListener('change', garder);
  bloc.addEventListener('submit', (e) => {
    e.preventDefault();
    if (garder() && premiereFois) {
      accueil = false;
      afficherJour();
    }
  });
  return bloc;
}

function appliquerStyle() {
  const racine = document.documentElement;
  if (etat.style === 'auto') delete racine.dataset.style;
  else racine.dataset.style = etat.style;
  $('meta[name="theme-color"]').content = getComputedStyle(racine).getPropertyValue('--fond').trim();
}

// Les textes fixes de la page : onglets, date et phrase de fin.
function appliquerLangue() {
  document.documentElement.lang = etat.langue;
  for (const b of document.querySelectorAll('#onglets button')) b.querySelector('span').textContent = t(b.dataset.vue);
  afficherDate();
}

// La date de l'édition à l'écran et le bas du fil, avec le lien vers la veille ou le retour.
function afficherDate() {
  const date = vue === 'hier' ? hier?.date : edition?.date;
  // Sur deux lignes, la date tient à droite du logo, même sur un petit écran.
  if (date) $('#date').replaceChildren(el('strong', '', jour(date, { weekday: 'long' })), el('span', '', jour(date, { day: 'numeric', month: 'long' })));
  if (vue === 'hier') $('#fin').replaceChildren(bouton('discret', t('hierRetour'), () => montrer('jour')));
  else $('#fin').replaceChildren(t('fin'), ...(veille() ? [el('br'), bouton('discret', t('hierRevoir'), ouvrirHier)] : []));
}

// Un bloc de boutons radio pour un réglage à choix unique.
function choixUnique(titre, classe, nom, options, actuel, choisir) {
  const bloc = el('section', 'bloc');
  const liste = el('div', classe);
  for (const option of options) {
    const etiquette = el('label');
    const rond = el('input');
    rond.type = 'radio';
    rond.name = nom;
    rond.checked = actuel === option.id;
    rond.addEventListener('change', () => choisir(option.id));
    etiquette.append(rond);
    if (option.pastille) etiquette.append(option.pastille);
    etiquette.append(option.nom);
    liste.append(etiquette);
  }
  bloc.append(el('h2', '', titre), liste);
  return bloc;
}

const choixLangue = () =>
  choixUnique(t('langue'), 'langues', 'langue', LANGUES, etat.langue, (langue) => {
    etat = { ...etat, langue };
    enregistrer();
    reprendreNotifs();
    appliquerLangue();
    afficherReglages();
  });

function choixStyle() {
  const options = STYLES.map(({ id, nom }) => {
    const pastille = el('span', 'pastille');
    if (id !== 'auto') pastille.dataset.style = id;
    return { id, nom: etat.langue === 'en' ? STYLES_EN[id] : nom, pastille };
  });
  return choixUnique(t('couleur'), 'styles', 'style', options, etat.style, (style) => {
    etat = { ...etat, style };
    enregistrer();
    appliquerStyle();
  });
}

// Chrome annonce que la page peut s'installer ; on garde l'invitation pour le bouton des réglages.
let invitation = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  invitation = e;
  $('.astuce')?.replaceWith(astuceInstallation()); // l'invitation arrive souvent après l'affichage
});

// Le bouton d'installation de Chrome ; ensuite, il laisse la place à la marche à suivre.
function boutonInstaller() {
  const zone = el('div');
  zone.setAttribute('role', 'status');
  const b = bouton('principal', t('installerBouton'), async () => {
    const demande = invitation;
    invitation = null; // une invitation ne sert qu'une fois
    b.disabled = true;
    let acceptee = false;
    try {
      await demande.prompt();
      acceptee = (await demande.userChoice).outcome === 'accepted';
    } catch (erreur) {
      console.warn('Installation impossible', erreur);
    }
    zone.replaceChildren(acceptee ? el('p', '', t('installerFait')) : avecIcones(t('installerMenu')));
  });
  zone.append(b);
  return zone;
}

const dejaInstallee = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const surIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

// Les réglages secondaires restent repliés : une ligne par titre, qu'on ouvre au besoin.
function volet(titre, ...contenu) {
  const v = el('details', 'volet');
  v.append(el('summary', '', titre), ...contenu);
  return v;
}

// Sous l'inscription : sur iPhone, l'appli installée repart de zéro, mieux vaut l'installer avant.
function astuceInstallation() {
  const bloc = el('section', 'bloc astuce');
  const icone = el('span', 'icone');
  icone.innerHTML = ICONE_AJOUTER;
  const titre = el('h2');
  titre.append(icone, t('installerAccueil'));
  bloc.append(titre, invitation ? boutonInstaller() : avecIcones(t(surIphone() ? 'installerIphone' : 'installerMenu')));
  if (surIphone()) bloc.append(el('p', '', t('installerAvant')));
  return bloc;
}

function choixInstallation() {
  const bloc = volet(t('installer'), el('p', '', t('installerAide')));
  if (surIphone()) {
    bloc.append(avecIcones(t('installerIphone')), el('p', 'vide', t('installerIphoneNote')));
  } else if (invitation) {
    bloc.append(boutonInstaller());
  } else {
    bloc.append(avecIcones(t('installerMenu')));
  }
  return bloc;
}

// Rappelle à la base les choix de cet appareil : l'abonnement, la langue ou le joueur ont pu changer.
async function reprendreNotifs() {
  if (!etat.notifs || !etat.profil?.inscrit) return;
  try {
    if (possibles() && Notification.permission === 'granted') await activer(etat.profil.jeton, etat.notifs, etat.langue);
    else {
      const { notifs, ...reste } = etat; // autorisation retirée dans le téléphone
      etat = reste;
      enregistrer();
    }
  } catch (erreur) {
    console.warn('Notifications non mises à jour', erreur);
  }
}

// Demande l'autorisation puis enregistre les choix. Rend faux si la personne refuse.
// À appeler dès le toucher : l'iPhone n'affiche sa demande qu'à cette condition.
async function activerNotifs(voulu) {
  if ((await Notification.requestPermission()) !== 'granted') return false;
  if (!(await synchro())) throw new Error('base injoignable');
  await activer(etat.profil.jeton, voulu, etat.langue);
  etat = { ...etat, notifs: voulu, notifsProposees: true };
  enregistrer();
  return true;
}

const notifsAProposer = () => dejaInstallee() && possibles() && !etat.notifs && !etat.notifsProposees && Notification.permission !== 'denied';

// Dans l'appli installée, « Continuer » fait apparaître tout de suite la demande du téléphone.
async function demanderNotifs() {
  etat = { ...etat, notifsProposees: true };
  try {
    if (await activerNotifs(PAR_DEFAUT)) return annoncer(t('notifsActivees'));
    if (Notification.permission === 'denied') return;
  } catch (erreur) {
    console.warn('Notifications impossibles', erreur);
  }
  // Demande restée sans réponse ou réseau absent : le message permet de réessayer.
  etat = { ...etat, notifsProposees: false };
  proposerNotifs();
}

// Pour les joueurs déjà inscrits : un message propose les notifications, une seule fois.
function proposerNotifs() {
  if (!notifsAProposer() || $('dialog')) return;
  const fenetre = el('dialog', 'bloc proposition');
  const titre = el('h2', '', t('notifsProposer'));
  titre.id = 'titre-proposition';
  // Sinon « Activer » s'affiche entouré, comme déjà choisi.
  titre.tabIndex = -1;
  titre.autofocus = true;
  fenetre.setAttribute('aria-labelledby', titre.id);
  const message = el('p', 'message');
  message.setAttribute('role', 'status');
  const plusTard = bouton('secondaire', t('notifsPlusTard'), () => fenetre.close());
  const oui = bouton('principal', t('notifsActiver'), async () => {
    message.textContent = '';
    oui.disabled = true;
    try {
      if (await activerNotifs(PAR_DEFAUT)) {
        fenetre.close();
        annoncer(t('notifsActivees'));
        return;
      }
      message.textContent = t('notifsRefus');
      oui.hidden = true;
      plusTard.textContent = t('fermer');
    } catch (erreur) {
      console.warn('Notifications impossibles', erreur);
      message.textContent = t('reseau');
    }
    oui.disabled = false;
  });
  const boutons = el('div', 'boutons');
  boutons.append(oui, plusTard);
  fenetre.append(titre, el('p', '', t('notifsProposerAide')), message, boutons);
  // Fermée d'une façon ou d'une autre, elle ne revient pas : le réglage reste dans Réglages.
  fenetre.addEventListener('close', () => {
    fenetre.remove();
    etat = { ...etat, notifsProposees: true };
    enregistrer();
  });
  document.body.append(fenetre);
  fenetre.showModal();
}

// Une ligne pour activer et choisir l'heure, une ligne pour choisir quoi recevoir.
function choixNotifs() {
  if (surIphone() && !dejaInstallee()) return volet(t('notifs'), el('p', 'vide', t('notifsInstaller')));
  if (!possibles()) return volet(t('notifs'), el('p', 'vide', t('notifsImpossible')));

  const choix = etat.notifs ?? PAR_DEFAUT;
  const message = el('p', 'message');
  message.setAttribute('role', 'status');
  const caseACocher = (libelle, cochee) => {
    const etiquette = el('label');
    const c = el('input');
    c.type = 'checkbox';
    c.checked = cochee;
    etiquette.append(c, libelle);
    return { etiquette, c };
  };

  const actif = caseACocher(t('notifsMatin'), Boolean(etat.notifs));
  const heure = el('select');
  heure.setAttribute('aria-label', t('notifsHeure'));
  for (const h of HEURES) {
    const option = el('option', '', new Date(`2026-01-01T${h}`).toLocaleTimeString(t('locale'), { hour: 'numeric', minute: '2-digit' }));
    option.value = h;
    heure.append(option);
  }
  heure.value = choix.heure;
  const ligne = el('div', 'tete');
  ligne.append(actif.etiquette, heure);

  const types = TYPES.map((id) => ({ id, ...caseACocher(t(`notifs_${id}`), choix.types.includes(id)) }));
  const liste = el('div', 'types');
  liste.append(...types.map((x) => x.etiquette));

  const bloc = volet(t('notifs'), ligne, liste, message);
  const appliquer = async (source) => {
    const voulu = { heure: heure.value, types: types.filter((x) => x.c.checked).map((x) => x.id) };
    if (!voulu.types.length) {
      source.checked = true; // au moins une sorte ; pour tout couper, il y a la première case
      message.textContent = t('notifsUne');
      return;
    }
    // Rien n'est encore activé : changer l'heure ou les sortes ne demande pas l'autorisation.
    if (!actif.c.checked && source !== actif.c) return;
    message.textContent = '';
    bloc.inert = true;
    try {
      if (actif.c.checked) {
        if (!(await activerNotifs(voulu))) {
          actif.c.checked = false;
          message.textContent = t('notifsRefus');
          return;
        }
        message.textContent = t('enregistre');
      } else {
        await couper(etat.profil.jeton);
        const { notifs, ...reste } = etat;
        etat = { ...reste, notifsProposees: true }; // coupées exprès : on ne les repropose pas
        enregistrer();
        message.textContent = t('notifsCoupees');
      }
    } catch (erreur) {
      console.warn('Notifications impossibles', erreur);
      actif.c.checked = Boolean(etat.notifs);
      message.textContent = t('reseau');
    } finally {
      bloc.inert = false;
    }
  };
  bloc.addEventListener('change', (e) => {
    e.stopPropagation();
    appliquer(e.target);
  });
  return bloc;
}

function afficherReglages() {
  const page = $('#reglages');
  const duo = el('div', 'duo');
  duo.append(choixLangue(), choixStyle());
  const volets = el('div', 'bloc volets');
  page.replaceChildren(choixThemes(false), duo, volets);
  volets.append(choixNotifs());
  if (!dejaInstallee()) volets.append(choixInstallation());
  volets.append(choixTransfert(page));

  const gouts = volet(t('gouts'), el('p', '', t('goutsAide')));
  const texte = resumeGouts(etat.likes);
  if (texte) {
    const zone = el('textarea');
    zone.readOnly = true;
    zone.rows = 8;
    zone.value = texte;
    const message = el('p', 'message');
    message.setAttribute('role', 'status');
    gouts.append(
      zone,
      bouton('principal', t('copier'), async () => {
        try {
          await navigator.clipboard.writeText(texte);
          message.textContent = t('copie');
        } catch {
          zone.select();
          message.textContent = t('selectionne');
        }
      }),
      message,
    );
  } else {
    gouts.append(el('p', 'vide', t('aimeQuelques')));
  }
  volets.append(gouts, donnerAvis(), choixNom(), choixDonnees());
}

const SUJETS_AVIS = ['infos', 'quiz', 'groupes', 'presentation', 'bug', 'autre'];

// Cinq étoiles, un sujet et quelques mots, lus par le créateur dans la base.
function donnerAvis() {
  let note = 0;
  const etoiles = el('div', 'etoiles');
  etoiles.setAttribute('role', 'group');
  etoiles.setAttribute('aria-label', t('avisNote'));
  const noter = (n) => {
    note = n;
    [...etoiles.children].forEach((b, i) => {
      b.textContent = i < n ? '★' : '☆';
      b.setAttribute('aria-pressed', String(i + 1 === n));
    });
    envoyer.disabled = !n;
  };
  for (let n = 1; n <= 5; n++) {
    const b = bouton('etoile', '', () => noter(n));
    b.setAttribute('aria-label', `${n}/5`);
    etoiles.append(b);
  }

  const sujet = el('select');
  sujet.setAttribute('aria-label', t('avisSujet'));
  for (const id of SUJETS_AVIS) {
    const option = el('option', '', t(`avis_${id}`));
    option.value = id;
    sujet.append(option);
  }
  const ligne = el('div', 'tete');
  ligne.append(etoiles, sujet);

  const texte = el('textarea', 'saisie');
  texte.rows = 2;
  texte.maxLength = 1000;
  texte.placeholder = t('avisTexte');
  texte.setAttribute('aria-label', t('avisTexte'));
  const message = el('p', 'message');
  message.setAttribute('role', 'status');
  const envoyer = bouton('principal', t('avisEnvoyer'), async () => {
    message.textContent = '';
    envoyer.disabled = true;
    try {
      if (!(await synchro())) throw new Error('base injoignable');
      const recu = await appeler('donner_avis', { p_jeton: etat.profil.jeton, p_note: note, p_sujet: sujet.value, p_texte: texte.value });
      message.textContent = t(recu ? 'avisMerci' : 'avisTrop');
      if (recu) {
        texte.value = '';
        noter(0);
      }
    } catch (erreur) {
      console.warn('Avis non envoyé', erreur);
      message.textContent = t('reseau');
    }
    envoyer.disabled = !note;
  });
  noter(0);
  const bloc = volet(t('avis'), ligne, texte, envoyer, message);
  bloc.addEventListener('change', (e) => e.stopPropagation()); // ne touche pas au code de transfert
  return bloc;
}

// Pour corriger une faute faite à l'inscription ; les scores et les groupes restent.
function choixNom() {
  const formulaire = el('form');
  const prenom = champNom(t('prenom'), 'given-name', etat.profil.prenom);
  const nom = champNom(t('nomFamille'), 'family-name', etat.profil.nom);
  const message = el('p', 'message');
  message.setAttribute('role', 'status');
  const valider = el('button', 'principal', t('enregistrer'));
  formulaire.append(prenom.etiquette, nom.etiquette, valider, message);
  formulaire.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!prenom.saisie.value.trim() || !nom.saisie.value.trim()) return;
    message.textContent = '';
    valider.disabled = true;
    try {
      if (!(await synchro())) throw new Error('base injoignable');
      const corrige = await renommer(etat.profil, prenom.saisie.value, nom.saisie.value);
      etat = { ...etat, profil: { ...etat.profil, ...corrige } };
      prenom.saisie.value = corrige.prenom;
      nom.saisie.value = corrige.nom;
      message.textContent = enregistrer() ? t('nomCorrige') : t('nonEnregistre');
    } catch (erreur) {
      console.warn('Nom non corrigé', erreur);
      message.textContent = t('reseau');
    }
    valider.disabled = false;
  });
  return volet(t('monNom'), formulaire);
}

function choixDonnees() {
  const message = el('p', 'message');
  message.setAttribute('role', 'status');
  const supprimer = bouton('secondaire', t('supprimer'), async () => {
    if (!confirm(t('supprimerSur'))) return;
    try {
      await appeler('supprimer_moi', { p_jeton: etat.profil.jeton });
      oublierProfil();
    } catch (erreur) {
      console.warn('Suppression impossible', erreur);
      message.textContent = t('reseau');
    }
  });
  return volet(t('mesDonnees'), el('p', '', `${etat.profil.prenom} ${etat.profil.nom}`), el('p', '', t('donnees')), supprimer, message);
}

// Le bouton retour d'Android ramène à « Today » avant de quitter l'appli : les autres onglets
// partagent une seule étape de plus dans l'historique.
history.scrollRestoration = 'manual';
function suivreHistorique(nom) {
  const enPlus = Boolean(history.state?.onglet);
  if (nom === 'jour') {
    if (enPlus) history.back();
  } else if (enPlus) history.replaceState({ onglet: nom }, '');
  else history.pushState({ onglet: nom }, '');
}
window.addEventListener('popstate', () => {
  const nom = history.state?.onglet ?? 'jour';
  if (nom !== vue) montrer(nom);
});

// La veille se lit dans l'onglet du jour.
const ongletDe = (nom) => (nom === 'hier' ? 'jour' : nom);

function montrer(nom) {
  montrerOngletAdmin();
  if ((nom === 'admin' && boutonAdmin.hidden) || (nom === 'hier' && !veille())) nom = 'jour';
  vue = nom;
  suivreHistorique(etat.profil ? nom : 'jour');
  if (!etat.profil) return afficherInscription();
  $('#onglets').hidden = false;
  $('#page .inscription')?.remove(); // le formulaire rempli ne doit pas resservir
  if (nom !== 'quiz') revelee = null;
  for (const b of document.querySelectorAll('#onglets button')) b.setAttribute('aria-current', String(b.dataset.vue === ongletDe(nom)));
  const fil = ongletDe(nom) === 'jour';
  $('#sommaire').hidden = !fil;
  $('#page').hidden = !fil;
  $('#fin').hidden = !fil || !edition;
  $('#quiz').hidden = nom !== 'quiz';
  $('#favoris').hidden = nom !== 'favoris';
  $('#reglages').hidden = nom !== 'reglages';
  $('#admin').hidden = nom !== 'admin';
  afficherDate();
  if (nom === 'jour') afficherJour();
  if (nom === 'hier') afficherHier();
  if (nom === 'quiz') {
    afficherQuiz();
    actualiserGroupes();
  }
  if (nom === 'favoris') afficherFavoris();
  if (nom === 'reglages') afficherReglages();
  if (nom === 'admin') afficherAdmin();
  window.scrollTo({ top: 0, behavior: 'instant' });
  $('#onglets').classList.remove('reduite');
  proposerNotifs();
}

// Comme sur iOS : la barre se réduit quand on avance dans la lecture, et revient quand on remonte.
let dernierY = 0;
window.addEventListener(
  'scroll',
  () => {
    // Le rebond de l'iPhone en bout de page ne compte pas.
    const y = Math.min(Math.max(window.scrollY, 0), document.documentElement.scrollHeight - window.innerHeight);
    if (Math.abs(y - dernierY) < 8) return;
    $('#onglets').classList.toggle('reduite', y > dernierY && y > 40);
    dernierY = y;
  },
  { passive: true },
);

for (const b of document.querySelectorAll('#onglets button')) b.addEventListener('click', () => montrer(b.dataset.vue));

// Balayer vers la gauche ou la droite passe à l'onglet voisin.
const onglets = () => [...document.querySelectorAll('#onglets button:not([hidden])')].map((b) => b.dataset.vue);
let depart = null;
document.addEventListener(
  'touchstart',
  (e) => {
    const { clientX: x, clientY: y } = e.touches[0];
    // La rangée des rubriques, les zones de texte et les graphiques gardent leur geste ; les bords servent au « retour » du téléphone.
    const reserve = !etat.profil || e.touches.length > 1 || e.target.closest('#sommaire, textarea, input, dialog, .dessin') || x < 24 || x > window.innerWidth - 24;
    depart = reserve ? null : { x, y, heure: e.timeStamp };
  },
  { passive: true },
);
document.addEventListener('touchcancel', () => (depart = null));
document.addEventListener('touchend', (e) => {
  if (!depart) return;
  const dx = e.changedTouches[0].clientX - depart.x;
  const dy = e.changedTouches[0].clientY - depart.y;
  const vif = e.timeStamp - depart.heure < 600;
  depart = null;
  // Un geste court, lent ou penché est un défilement, pas un balayage.
  if (!vif || Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(dy) || String(getSelection())) return;
  const suivant = onglets()[onglets().indexOf(ongletDe(vue)) + (dx < 0 ? 1 : -1)];
  if (!suivant) return;
  montrer(suivant);
  glisser(dx < 0 ? 'de-droite' : 'de-gauche');
});

// La nouvelle vue arrive du côté d'où le doigt l'a tirée.
function glisser(sens) {
  const zone = $('main');
  zone.classList.remove('de-droite', 'de-gauche');
  void zone.offsetWidth; // relance l'animation si on balaie deux fois de suite
  zone.classList.add(sens);
  zone.addEventListener('animationend', () => zone.classList.remove(sens), { once: true });
}

if (!accueil) enregistrer();
appliquerStyle();
appliquerLangue();
// Un autre onglet ouvert sur la page ne doit pas écraser ce qui vient d'être enregistré.
window.addEventListener('storage', (e) => {
  if (e.key !== CLE) return;
  etat = avecGraine(lireEtat(e.newValue));
  appliquerStyle();
  appliquerLangue();
  montrer(vue);
});

let horsLigne = false;

// Un fichier d'appoint (la veille, le secours) : sans lui, la page marche quand même.
const chargerAppoint = async (fichier) => {
  try {
    const reponse = await fetch(fichier, { cache: 'no-cache' });
    return reponse.ok ? await reponse.json() : null;
  } catch {
    return null;
  }
};

async function chargerEdition() {
  try {
    const enRoute = chargerAppoint('./hier.json');
    const reponse = await fetch('./edition.json', { cache: 'no-cache' });
    if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`);
    let recue = await reponse.json();
    let veilleRecue = (await enRoute) ?? hier;
    horsLigne = reponse.headers.has('x-hors-ligne');
    // L'édition du matin n'est pas sortie. Hors ligne, on ne peut pas le savoir : on garde la dernière lue.
    const secours = !horsLigne && secoursAttendu(recue.date) ? await chargerAppoint('./secours.json') : null;
    if (secours?.sections?.length) {
      veilleRecue = recue;
      recue = enSecours(secours, recue.date);
    }
    $('#avis').textContent = horsLigne ? t('horsLigne') : recue.secours ? t('secours') : '';
    // Rien de neuf : on ne redessine pas, pour garder la position de lecture.
    if (JSON.stringify([recue, veilleRecue]) === JSON.stringify([edition, hier])) return;
    // Une nouvelle édition ramène au fil du jour.
    if (vue === 'hier' && edition && recue.date !== edition.date) vue = 'jour';
    edition = recue;
    hier = veilleRecue;
    revelee = null;
    appliquerLangue();
    montrer(vue);
  } catch (erreur) {
    console.error(erreur);
    if (!edition) $('#page').textContent = t('erreur');
  }
}

await chargerEdition();
synchro().then(reprendreNotifs);
verifierCreateur();

// Installée, l'appli reste ouverte des jours : au retour, on va chercher l'édition du matin.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  synchro();
  if (horsLigne || edition?.secours || edition?.date !== aujourdHui()) chargerEdition();
});
window.addEventListener('online', () => {
  synchro();
  chargerEdition();
});

// Pas sur « localhost », où d'autres projets partagent la même adresse ; 127.0.0.1 permet de tester.
if (location.hostname !== 'localhost') {
  navigator.serviceWorker?.register('./sw.js').catch((erreur) => console.warn('Hors ligne indisponible', erreur));
}

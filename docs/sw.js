// Lecture hors ligne : le réseau d'abord, la dernière copie enregistrée quand il manque ou traîne.
const CACHE = 'g-know';
const FICHIERS = [
  './',
  './style.css',
  './app.mjs',
  './admin.mjs',
  './base.mjs',
  './edition.mjs',
  './langue.mjs',
  './memoire.mjs',
  './notifs.mjs',
  './quiz.mjs',
  './edition.json',
  './hier.json',
  './manifest.webmanifest',
  './logo.svg',
  './icone-180.png',
  './icone-192.png',
  './icone-512.png',
  './icone-notif-96.png',
];
const DELAI = 2500; // au-delà, on n'attend plus le réseau
const PAUSE = 10_000; // après une panne, tout vient de la copie : pas d'attente à chaque fichier ni de versions mêlées
let enPanneJusqua = 0;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FICHIERS.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  // Un lien partagé (?info=…) ouvre la même page : une seule copie suffit.
  e.respondWith(repondre(e, url.origin + url.pathname));
});

async function repondre(e, cle) {
  const cache = await caches.open(CACHE);
  const copie = await cache.match(cle);
  const reseau = fetch(e.request).then((reponse) => {
    if (reponse.ok) e.waitUntil(cache.put(cle, reponse.clone()));
    return reponse;
  });
  if (!copie) return reseau;
  e.waitUntil(reseau.catch(() => {})); // une réponse tardive met quand même la copie à jour
  if (Date.now() < enPanneJusqua) return horsLigne(copie);
  try {
    const reponse = await Promise.race([reseau, new Promise((_, non) => setTimeout(non, DELAI, new Error('trop long')))]);
    if (reponse.status >= 500) throw new Error(`HTTP ${reponse.status}`);
    return reponse;
  } catch {
    enPanneJusqua = Date.now() + PAUSE;
    return horsLigne(copie);
  }
}

// La notification du matin, préparée par supabase/functions/notifications.
self.addEventListener('push', (e) => {
  let message = {};
  try {
    message = e.data.json();
  } catch {
    /* message vide ou illisible : on affiche quand même quelque chose, le navigateur l'exige */
  }
  // Pour Android : « badge » est la petite icône blanche en haut de l'écran ; sans « renotify », le message
  // du jour remplacerait en silence celui de la veille s'il est encore affiché.
  const options = { body: message.corps ?? '', icon: './icone-192.png', badge: './icone-notif-96.png', tag: message.tag ?? 'matin', renotify: true };
  e.waitUntil(self.registration.showNotification(message.titre ?? 'Wisdaily', options));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(([ouverte]) => (ouverte ? ouverte.focus() : self.clients.openWindow('./'))),
  );
});

// La page lit cet en-tête pour prévenir que l'édition vient de la copie.
function horsLigne(copie) {
  const entetes = new Headers(copie.headers);
  entetes.set('x-hors-ligne', '1');
  return new Response(copie.body, { status: copie.status, statusText: copie.statusText, headers: entetes });
}

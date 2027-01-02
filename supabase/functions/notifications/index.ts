// Envoie les notifications du matin. Appelée seulement par la base (supabase/notifications.sql), avec sa clé.
import postgres from 'npm:postgres@3.4.7';
import webpush from 'npm:web-push@3.6.7';
import { alerte, bienvenue, composer, secoursEnLigne } from './message.mjs';

const SITE = 'https://wisdaily.pages.dev';
const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 2 });

const secret = async (nom: string) => (await sql`select decrypted_secret as v from vault.decrypted_secrets where name = ${nom}`)[0]?.v;

// Les clés d'envoi sont créées au premier appel ; la privée reste dans le coffre de la base.
async function clesEnvoi() {
  const existantes = await secret('cles_envoi');
  if (existantes) return JSON.parse(existantes);
  const cles = webpush.generateVAPIDKeys();
  await sql`select vault.create_secret(${JSON.stringify(cles)}, 'cles_envoi')`;
  return cles;
}

const jourParis = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });

const heureParis = () => new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).slice(0, 16);

const lire = async (fichier: string) => (await fetch(`${SITE}/${fichier}?t=${Date.now()}`, { signal: AbortSignal.timeout(8000) })).json();

// « avecSecours » : l'édition de secours compte aussi, puisque l'appli la montre à la place.
async function editionPrete(jour = jourParis(), avecSecours = false) {
  try {
    const { date } = await lire('edition.json');
    if (date === jour) return true;
    return avecSecours && secoursEnLigne(date, heureParis()) && (await lire('secours.json')).sections.length > 0;
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  const cle = await secret('cle_notifications');
  if (!cle || req.headers.get('x-cle') !== cle) return new Response('refusé', { status: 401 });
  const corps = await req.json().catch(() => ({}));
  const cles = await clesEnvoi();

  const envoyer = async (a: { endpoint: string; p256dh: string; auth: string }, message: unknown) => {
    const { endpoint, method, headers, body } = webpush.generateRequestDetails(
      { endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } },
      JSON.stringify(message),
      // « high » : sinon un Android en veille attend d'être réveillé pour l'afficher.
      { TTL: 6 * 3600, urgency: 'high', vapidDetails: { subject: SITE, publicKey: cles.publicKey, privateKey: cles.privateKey } },
    );
    delete headers['Content-Length'];
    const r = await fetch(endpoint, { method, headers, body, signal: AbortSignal.timeout(10_000) });
    // L'appareil s'est désabonné : on l'oublie.
    if (r.status === 404 || r.status === 410) await sql`delete from public.abonnements where endpoint = ${a.endpoint}`;
    if (!r.ok) console.error('envoi refusé', new URL(endpoint).host, r.status, (await r.text()).slice(0, 200));
    return r.status;
  };

  let envois: [any, unknown][] = [];
  if (corps.bienvenue) {
    const abonnes = await sql`select endpoint, p256dh, auth, langue from public.abonnements where endpoint = ${corps.bienvenue}`;
    envois = abonnes.map((a: any) => [a, bienvenue(a.langue)]);
  } else if (corps.alerte) {
    // L'édition de ce jour manque : on prévient le créateur, une seule fois.
    if (!(await editionPrete(corps.alerte))) {
      const abonnes = await sql`select a.endpoint, a.p256dh, a.auth, a.langue from public.abonnements a join interne.createurs c using (joueur_id)
        where not exists (select 1 from interne.alertes where jour = ${corps.alerte}::date)`;
      envois = abonnes.map((a: any) => [a, alerte(a.langue)]);
    }
  } else if (!corps.cle) {
    const prete = await editionPrete(jourParis(), true);
    const abonnes = await sql`select * from interne.prendre_envois(${prete})`;
    envois = abonnes.map((a: any) => [a, composer({ ...a, prete })]);
  }
  const resultats = await Promise.allSettled(envois.filter(([, m]) => m).map(([a, m]) => envoyer(a, m)));
  const statuts = resultats.map((r) => (r.status === 'fulfilled' ? r.value : `erreur : ${r.reason?.message}`));
  if (statuts.length) console.log('envois', statuts);
  // Notée seulement une fois partie : sinon, on réessaie au passage suivant.
  if (corps.alerte && statuts.includes(201)) await sql`insert into interne.alertes (jour) values (${corps.alerte}::date) on conflict do nothing`;
  return Response.json({ clePublique: cles.publicKey, statuts });
});

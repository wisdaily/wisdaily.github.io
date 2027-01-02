
-- Notifications du matin : un abonnement par appareil, avec son heure (de Paris) et ses choix.
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

create table public.abonnements (
  -- Seuls les services d'envoi des navigateurs sont acceptés : la base n'écrit nulle part ailleurs.
  endpoint text primary key check (length(endpoint) <= 1000 and endpoint ~ '^https://([a-z0-9-]+\.)*(push\.apple\.com|googleapis\.com|google\.com|notify\.windows\.com|push\.services\.mozilla\.com)/'),
  joueur_id uuid not null references public.joueurs on delete cascade,
  p256dh text not null check (length(p256dh) between 80 and 100),
  auth text not null check (length(auth) between 16 and 40),
  heure time not null check (heure between '07:00' and '12:00'),
  types text[] not null check (cardinality(types) between 1 and 3 and types <@ array['infos', 'classement', 'recap']),
  langue text not null check (langue in ('fr', 'en')),
  dernier_envoi date,
  cree_le timestamptz not null default now()
);
create index on public.abonnements (joueur_id);
alter table public.abonnements enable row level security;
revoke all on public.abonnements from anon, authenticated;

-- Le mot de passe entre la base et la fonction d'envoi ; il ne sort jamais du coffre de Supabase.
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'cle_notifications');

create function interne.heure_paris() returns time
language sql stable set search_path = '' as $$ select (now() at time zone 'Europe/Paris')::time $$;

create function interne.appeler_envoi(p_corps jsonb) returns bigint
language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://dlunksbozsdfeajxjkjg.supabase.co/functions/v1/notifications',
    body := p_corps,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cle',
      (select decrypted_secret from vault.decrypted_secrets where name = 'cle_notifications')),
    timeout_milliseconds := 30000)
$$;

-- Un premier abonnement reçoit tout de suite un message de bienvenue : on voit que ça marche.
create function public.regler_notifications(p_jeton text, p_endpoint text, p_p256dh text, p_auth text, p_heure time, p_types text[], p_langue text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := interne.moi(p_jeton);
  v_nouveau boolean := not exists (select 1 from public.abonnements where endpoint = p_endpoint);
begin
  if v_id is null then raise exception 'inconnu'; end if;
  insert into public.abonnements as a (endpoint, joueur_id, p256dh, auth, heure, types, langue, dernier_envoi)
  values (p_endpoint, v_id, p_p256dh, p_auth, p_heure, p_types, p_langue,
          case when p_heure <= interne.heure_paris() then interne.aujourdhui() end)
  on conflict (endpoint) do update set joueur_id = v_id, p256dh = excluded.p256dh, auth = excluded.auth,
    heure = excluded.heure, types = excluded.types, langue = excluded.langue,
    dernier_envoi = coalesce(excluded.dernier_envoi, a.dernier_envoi);
  -- Cinq appareils au plus par joueur.
  delete from public.abonnements where joueur_id = v_id and endpoint <> p_endpoint and endpoint not in (
    select endpoint from public.abonnements where joueur_id = v_id and endpoint <> p_endpoint order by cree_le desc limit 4);
  if v_nouveau then perform interne.appeler_envoi(jsonb_build_object('bienvenue', p_endpoint)); end if;
end $$;

create function public.couper_notifications(p_jeton text, p_endpoint text) returns void
language sql security definer set search_path = '' as $$
  delete from public.abonnements where endpoint = p_endpoint and joueur_id = interne.moi(p_jeton)
$$;

-- Les groupes d'un joueur, avec les points d'hier et le total de chacun.
create function interne.groupes_du_matin(p_id uuid) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('code', g.code, 'membres', (
    select json_agg(json_build_object('id', j.id, 'nom', j.prenom || ' ' || upper(left(j.nom, 1)) || '.', 'moi', j.id = p_id,
      'hier', (select s.points from public.scores s where s.joueur_id = j.id and s.jour = interne.aujourdhui() - 1),
      'sur', (select s.sur from public.scores s where s.joueur_id = j.id and s.jour = interne.aujourdhui() - 1),
      'total', (select coalesce(sum(s.points), 0) from public.scores s
                where s.joueur_id = j.id and s.jour >= (g.cree_le at time zone 'Europe/Paris')::date)))
    from public.membres a join public.joueurs j on j.id = a.joueur_id where a.code = g.code
  )) order by g.cree_le), '[]'::json)
  from public.membres m join public.groupes g on g.code = m.code where m.joueur_id = p_id
$$;

-- Les envois à faire maintenant, marqués comme faits en même temps : personne n'est prévenu deux fois.
-- Si l'édition a du retard, ceux qui la demandent patientent jusqu'à 1 h 40.
create function interne.prendre_envois(p_prete boolean) returns table (endpoint text, p256dh text, auth text, types text[], langue text, groupes json)
language sql security definer set search_path = '' as $$
  update public.abonnements a set dernier_envoi = interne.aujourdhui()
  where a.dernier_envoi is distinct from interne.aujourdhui()
    and interne.heure_paris() between a.heure and a.heure + interval '2 hours'
    and (p_prete or not 'infos' = any (a.types) or interne.heure_paris() > a.heure + interval '100 minutes')
  returning a.endpoint, a.p256dh, a.auth, a.types, a.langue, interne.groupes_du_matin(a.joueur_id)
$$;

create function interne.envoi_du_matin() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.abonnements a where a.dernier_envoi is distinct from interne.aujourdhui()
             and interne.heure_paris() between a.heure and a.heure + interval '2 hours') then
    perform interne.appeler_envoi('{}'::jsonb);
  end if;
end $$;

revoke execute on function
  public.regler_notifications(text, text, text, text, time, text[], text),
  public.couper_notifications(text, text)
from public, anon, authenticated;
grant execute on function
  public.regler_notifications(text, text, text, text, time, text[], text),
  public.couper_notifications(text, text)
to anon;

-- Toutes les 10 minutes entre 5 h et 14 h UTC : couvre 7 h à 14 h à Paris, été comme hiver.
select cron.schedule('notifications-du-matin', '*/10 5-13 * * *', 'select interne.envoi_du_matin()');

-- L'alerte du créateur : à partir de 7 h 50, après la 2e tentative de 7 h 30, si l'édition du jour n'est pas en ligne, ses appareils abonnés
-- sont prévenus, une seule fois. « createurs » se remplit à la main, avec l'identifiant de ses joueurs.
create table interne.createurs (joueur_id uuid primary key references public.joueurs on delete cascade);
create table interne.alertes (jour date primary key, envoyee_le timestamptz not null default now());
alter table interne.createurs enable row level security;
alter table interne.alertes enable row level security;

create function interne.surveiller_edition() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if interne.heure_paris() between '07:50' and '09:05'
     and not exists (select 1 from interne.alertes where jour = interne.aujourdhui()) then
    perform interne.appeler_envoi(jsonb_build_object('alerte', interne.aujourdhui()));
  end if;
end $$;

select cron.schedule('alerte-edition', '*/10 5-8 * * *', 'select interne.surveiller_edition()');

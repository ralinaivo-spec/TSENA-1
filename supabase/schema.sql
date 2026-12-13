-- TSENA — installation du cloud (à exécuter une seule fois dans Supabase > SQL Editor > New query > Run)
-- Toutes les données de l'application sont stockées dans la table "records".
-- Une modification plus ancienne n'écrase jamais une modification plus récente.

create sequence if not exists public.records_rev_seq;

create table if not exists public.records (
  tbl        text        not null,
  id         text        not null,
  data       jsonb       not null,
  updated_at timestamptz not null,
  device     text,
  rev        bigint      not null default nextval('public.records_rev_seq'),
  primary key (tbl, id)
);
create index if not exists records_rev_idx on public.records (rev);

create or replace function public.records_keep_latest()
returns trigger language plpgsql as $$
begin
  if new.updated_at < old.updated_at then
    return null; -- la version déjà dans le cloud est plus récente : on la garde
  end if;
  new.rev := nextval('public.records_rev_seq');
  return new;
end $$;

drop trigger if exists records_keep_latest on public.records;
create trigger records_keep_latest before update on public.records
  for each row execute function public.records_keep_latest();

-- Sauvegardes complètes conservées dans le cloud.
create table if not exists public.backups (
  id         uuid        primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  label      text,
  device     text,
  data       jsonb       not null
);

-- Sécurité : seuls les comptes cloud inscrits dans « members » ont accès aux données.
-- Après avoir créé le compte cloud de la société, inscrivez-le (voir docs/GUIDE_CLOUD.md, étape 3).
alter table public.records enable row level security;
alter table public.backups enable row level security;

create table if not exists public.members (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  email    text,
  note     text,
  added_at timestamptz not null default now()
);
alter table public.members enable row level security;          -- aucune règle : invisible depuis les appareils
revoke all on table public.members from anon, authenticated;

create or replace function public.is_member() returns boolean
  language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.members m where m.user_id = auth.uid()) $$;
revoke all on function public.is_member() from public, anon;
grant execute on function public.is_member() to authenticated;

-- Script relancé sur un cloud déjà utilisé : les comptes déjà connectés restent autorisés.
insert into public.members (user_id, email, note)
select id, email, 'Inscrit automatiquement : compte déjà utilisé par les appareils'
from auth.users where last_sign_in_at is not null
on conflict (user_id) do nothing;

drop policy if exists "records_company" on public.records;
drop policy if exists "backups_company" on public.backups;
drop policy if exists "records_members" on public.records;
create policy "records_members" on public.records for all to authenticated
  using ((select public.is_member())) with check ((select public.is_member()));
drop policy if exists "backups_members" on public.backups;
create policy "backups_members" on public.backups for all to authenticated
  using ((select public.is_member())) with check ((select public.is_member()));

-- Droits d'accès pour les appareils connectés (nécessaire sur les projets récents).
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.records to authenticated;
grant select, insert, update, delete on public.backups to authenticated;
grant usage, select on sequence public.records_rev_seq to authenticated;

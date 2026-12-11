-- TSENA — sécurité du cloud : accès réservé aux comptes inscrits comme membres.
-- Avant : tout compte créé dans le projet Supabase pouvait lire et modifier toutes les données.
-- Après : seuls les comptes de la table « members » y ont accès. Les comptes déjà utilisés par les appareils
-- (au moins une connexion) sont inscrits d'abord, dans la même opération : aucun appareil n'est coupé.
-- Les données ne sont pas touchées. Retour arrière : supabase/securite-membres-retour.sql.
-- À exécuter une seule fois dans Supabase > SQL Editor > New query > Run (peut être relancé sans risque).

begin;

create table if not exists public.members (
  user_id  uuid primary key references auth.users (id) on delete cascade,
  email    text,
  note     text,
  added_at timestamptz not null default now()
);
alter table public.members enable row level security;          -- aucune règle : invisible depuis les appareils
revoke all on table public.members from anon, authenticated;

-- Le compte connecté est-il membre ? (lu avec les droits du propriétaire : la table reste cachée)
create or replace function public.is_member() returns boolean
  language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.members m where m.user_id = auth.uid()) $$;
revoke all on function public.is_member() from public, anon;
grant execute on function public.is_member() to authenticated;

-- 1. Inscrire d'abord tous les comptes réellement utilisés.
insert into public.members (user_id, email, note)
select id, email, 'Inscrit automatiquement : compte déjà utilisé par les appareils'
from auth.users where last_sign_in_at is not null
on conflict (user_id) do nothing;

-- 2. Nouvelles règles (créées avant de retirer les anciennes, dans la même transaction).
drop policy if exists "records_members" on public.records;
create policy "records_members" on public.records for all to authenticated
  using ((select public.is_member())) with check ((select public.is_member()));
drop policy if exists "backups_members" on public.backups;
create policy "backups_members" on public.backups for all to authenticated
  using ((select public.is_member())) with check ((select public.is_member()));

drop policy if exists "records_company" on public.records;
drop policy if exists "backups_company" on public.backups;

commit;

-- Vérification : la liste des membres (doit contenir le compte cloud de la société).
select user_id, email, added_at from public.members order by added_at;

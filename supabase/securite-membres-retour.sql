-- TSENA — RETOUR ARRIÈRE de supabase/securite-membres.sql : remet les règles d'avant
-- (tout compte connecté du projet a accès). Les données ne sont pas touchées.
-- La table « members » et la fonction is_member() sont gardées (sans effet une fois les anciennes règles remises).

begin;
drop policy if exists "records_company" on public.records;
create policy "records_company" on public.records for all to authenticated using (true) with check (true);
drop policy if exists "backups_company" on public.backups;
create policy "backups_company" on public.backups for all to authenticated using (true) with check (true);
drop policy if exists "records_members" on public.records;
drop policy if exists "backups_members" on public.backups;
commit;

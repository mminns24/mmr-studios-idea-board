create policy mmr_no_direct_idea_access on mmr_internal.mmr_ideas as restrictive for all to anon, authenticated using (false) with check (false);
create policy mmr_no_direct_admin_access on mmr_internal.mmr_studio_admins as restrictive for all to anon, authenticated using (false) with check (false);

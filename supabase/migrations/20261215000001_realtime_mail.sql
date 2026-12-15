-- The web app subscribes to changes on these tables to show new mail and
-- replies without a reload, but nothing ever added them to the publication
-- Supabase Realtime reads from. Safe to run if they were already added from
-- the dashboard. RLS still decides who receives which rows.
do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['threads', 'messages'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end
$$;

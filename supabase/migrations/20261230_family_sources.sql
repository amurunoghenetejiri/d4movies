-- Family video source sites (admin Sources tab)
create table if not exists public.family_sources (
  id text primary key,
  name text not null,
  base_url text not null,
  search_path text,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.family_sources enable row level security;

-- Public read so any visitor can resolve downloads from family sites
drop policy if exists "family_sources_public_read" on public.family_sources;
create policy "family_sources_public_read"
  on public.family_sources for select
  using (true);

-- Authenticated users can manage (tighten to admin in production if needed)
drop policy if exists "family_sources_auth_write" on public.family_sources;
create policy "family_sources_auth_write"
  on public.family_sources for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

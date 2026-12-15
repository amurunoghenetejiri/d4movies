-- Multi-quality / episode direct links (public contribute, no login required)
create table if not exists public.movie_sources (
  id uuid primary key default gen_random_uuid(),
  movie_id uuid not null references public.movies(id) on delete cascade,
  quality text not null,
  url text not null,
  label text,
  season int,
  episode int,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists movie_sources_unique_quality
  on public.movie_sources (movie_id, quality, coalesce(season, 0), coalesce(episode, 0));

create index if not exists movie_sources_movie_id_idx on public.movie_sources (movie_id);

alter table public.movie_sources enable row level security;

drop policy if exists "movie_sources_public_read" on public.movie_sources;
create policy "movie_sources_public_read"
  on public.movie_sources for select using (true);

drop policy if exists "movie_sources_public_insert" on public.movie_sources;
create policy "movie_sources_public_insert"
  on public.movie_sources for insert with check (true);

drop policy if exists "movie_sources_owner_delete" on public.movie_sources;
create policy "movie_sources_owner_delete"
  on public.movie_sources for delete
  using (
    created_by is null
    or auth.uid() = created_by
    or exists (
      select 1 from public.user_roles ur
      where ur.user_id = auth.uid() and ur.role in ('admin', 'moderator')
    )
  );

-- Allow anonymous catalogue publishes (link-only uploads, no moderator)
drop policy if exists "movies_public_insert" on public.movies;
create policy "movies_public_insert"
  on public.movies for insert with check (true);

drop policy if exists "movies_public_update_links" on public.movies;
create policy "movies_public_update_links"
  on public.movies for update using (true) with check (true);

-- Multi-quality direct links per movie (360p / 480p / 720p / 1080p / 4K)
create table if not exists public.movie_sources (
  id uuid primary key default gen_random_uuid(),
  movie_id uuid not null references public.movies(id) on delete cascade,
  quality text not null check (quality in ('360p','480p','720p','1080p','4K')),
  url text not null,
  label text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (movie_id, quality)
);

create index if not exists movie_sources_movie_id_idx on public.movie_sources (movie_id);

alter table public.movie_sources enable row level security;

create policy "movie_sources_public_read"
  on public.movie_sources for select
  using (true);

create policy "movie_sources_auth_insert"
  on public.movie_sources for insert
  to authenticated
  with check (auth.uid() = created_by);

create policy "movie_sources_owner_delete"
  on public.movie_sources for delete
  to authenticated
  using (auth.uid() = created_by or exists (
    select 1 from public.user_roles ur where ur.user_id = auth.uid() and ur.role in ('admin','moderator')
  ));

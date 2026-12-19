-- Remove duplicate Clayface uploads and Thor (user request 2026-12-19)
-- Run in Supabase SQL editor if auto-migrate is not applied.

delete from public.movie_sources
where movie_id in (
  select id from public.movies
  where slug in ('clayface-ef56', 'clayface-dw4a', 'thor-tqnj')
     or title ilike 'clayface'
     or (title ilike 'thor' and slug = 'thor-tqnj')
);

delete from public.movies
where slug in ('clayface-ef56', 'clayface-dw4a', 'thor-tqnj')
   or title ilike 'clayface'
   or (lower(title) = 'thor' and slug like 'thor-%');

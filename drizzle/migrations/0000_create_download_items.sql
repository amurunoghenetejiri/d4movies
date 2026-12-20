CREATE TABLE public.download_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  movie_id uuid NOT NULL REFERENCES public.movies(id) ON DELETE CASCADE,
  asset_key text NOT NULL,
  source_url text NOT NULL,
  quality text NOT NULL,
  season integer,
  episode integer,
  file_name text NOT NULL,
  status text NOT NULL DEFAULT 'queued',
  progress numeric NOT NULL DEFAULT 0,
  downloaded_bytes bigint NOT NULL DEFAULT 0,
  total_bytes bigint,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT download_items_user_movie_asset_key UNIQUE (user_id, movie_id, asset_key)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.download_items TO authenticated;
GRANT ALL ON public.download_items TO service_role;
ALTER TABLE public.download_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own download items"
  ON public.download_items
  FOR ALL
  TO authenticated
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);
CREATE INDEX download_items_user_created_idx ON public.download_items (user_id, created_at DESC);
CREATE INDEX download_items_movie_id_idx ON public.download_items (movie_id);
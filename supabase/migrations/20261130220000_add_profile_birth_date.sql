ALTER TABLE public.pos_profiles
  ADD COLUMN IF NOT EXISTS birth_date date;

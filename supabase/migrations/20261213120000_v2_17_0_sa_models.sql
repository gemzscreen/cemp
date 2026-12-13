-- CEMP v2.17.0: Structural Analysis saved models (SA-04). Each user's own 2D models, stored as the editor's JSON (kN, m).
-- NOT YET APPLIED: apply with apply_migration before or right after deploying v2.17.0. Until then the page saves on the device only.
create table public.sa_models (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  name text not null check (length(name) between 1 and 120),
  model jsonb not null check (jsonb_typeof(model) = 'object' and pg_column_size(model) < 1000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.sa_models(user_id, updated_at desc);
create trigger sa_models_updated before update on public.sa_models for each row execute function public.set_updated_at();
alter table public.sa_models enable row level security;
create policy sa_models_own on public.sa_models for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

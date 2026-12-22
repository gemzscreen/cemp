-- CEMP v3.27.0: Splice Zone runs (cost = ₱ lap steel + hoops, weight = kg of lap steel, max_ratio = failed checks; std = always).
alter table public.game_runs drop constraint game_runs_game_check;
alter table public.game_runs add constraint game_runs_game_check check (game in ('truss', 'cpm', 'beam', 'qty', 'hazard', 'pipe', 'splice'));

-- CEMP v2.12.0: Spot the Hazard runs (cost = seconds, weight = hazards found, max_ratio = misses; std = all found).
alter table public.game_runs drop constraint game_runs_game_check;
alter table public.game_runs add constraint game_runs_game_check check (game in ('truss', 'cpm', 'beam', 'qty', 'hazard'));

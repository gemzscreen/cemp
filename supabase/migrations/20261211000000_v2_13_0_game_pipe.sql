-- CEMP v2.13.0: Pipe Puzzle runs (cost = ₱ pipe + fittings, weight = metres of pipe, max_ratio = failed checks; std = always).
alter table public.game_runs drop constraint game_runs_game_check;
alter table public.game_runs add constraint game_runs_game_check check (game in ('truss', 'cpm', 'beam', 'qty', 'hazard', 'pipe'));

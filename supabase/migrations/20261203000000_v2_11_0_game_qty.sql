-- CEMP v2.11.0: Guess the Quantity runs (cost = % error of the guess, lower is better; std = played without the hint).
alter table public.game_runs drop constraint game_runs_game_check;
alter table public.game_runs add constraint game_runs_game_check check (game in ('truss', 'cpm', 'beam', 'qty'));

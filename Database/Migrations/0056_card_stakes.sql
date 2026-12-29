-- Tiến lên may be played for the free chips of the casino. Like everything there, no money or diamonds lead to them or away from them.
ALTER TABLE casino_rounds DROP CONSTRAINT casino_rounds_game_check, ADD CONSTRAINT casino_rounds_game_check CHECK (game IN ('slot','roulette','dice','blackjack','poker','tienlen'));

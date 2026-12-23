-- Persist the gold cheat switch and the balance to restore when it is disabled.
ALTER TABLE kingdoms ADD COLUMN cheat_gold INTEGER NOT NULL DEFAULT 0;
ALTER TABLE kingdoms ADD COLUMN cheat_gold_restore REAL;

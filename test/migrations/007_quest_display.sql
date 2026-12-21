-- Add display copy for quest cards; safe for databases that already applied migration 006.
ALTER TABLE daily_quests ADD COLUMN title TEXT NOT NULL DEFAULT '';
ALTER TABLE daily_quests ADD COLUMN description TEXT NOT NULL DEFAULT '';

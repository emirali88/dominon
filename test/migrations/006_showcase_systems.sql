CREATE TABLE IF NOT EXISTS world_cycle(
 id INTEGER PRIMARY KEY CHECK(id=1),season_index INTEGER NOT NULL,weather_index INTEGER NOT NULL,event_index INTEGER NOT NULL,
 season_started_at INTEGER NOT NULL,weather_started_at INTEGER NOT NULL,event_started_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS daily_quests(
 kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,quest_day TEXT NOT NULL,quest_key TEXT NOT NULL,
 progress INTEGER NOT NULL DEFAULT 0,goal INTEGER NOT NULL,reward_gold INTEGER NOT NULL DEFAULT 0,reward_food INTEGER NOT NULL DEFAULT 0,
 claimed_at INTEGER,PRIMARY KEY(kingdom_id,quest_day,quest_key)
);
CREATE INDEX IF NOT EXISTS daily_quests_day ON daily_quests(kingdom_id,quest_day);
CREATE TABLE IF NOT EXISTS achievement_unlocks(
 kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,achievement_key TEXT NOT NULL,unlocked_at INTEGER NOT NULL,
 PRIMARY KEY(kingdom_id,achievement_key)
);
CREATE INDEX IF NOT EXISTS achievement_unlocks_kingdom ON achievement_unlocks(kingdom_id,unlocked_at DESC);

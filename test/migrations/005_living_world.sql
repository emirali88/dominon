-- Living world: AI rulers, diplomacy, royal messages and research.
ALTER TABLE kingdoms ADD COLUMN is_ai INTEGER NOT NULL DEFAULT 0;
ALTER TABLE kingdoms ADD COLUMN personality TEXT NOT NULL DEFAULT 'defensive';
ALTER TABLE kingdoms ADD COLUMN era INTEGER NOT NULL DEFAULT 1;
ALTER TABLE kingdoms ADD COLUMN reputation INTEGER NOT NULL DEFAULT 50;
ALTER TABLE kingdoms ADD COLUMN ai_last_action INTEGER NOT NULL DEFAULT 0;
ALTER TABLE kingdoms ADD COLUMN tax_rate INTEGER NOT NULL DEFAULT 10;
ALTER TABLE kingdoms ADD COLUMN happiness INTEGER NOT NULL DEFAULT 75;
CREATE TABLE diplomacy(kingdom_a INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,kingdom_b INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,status TEXT NOT NULL DEFAULT 'neutral',relation INTEGER NOT NULL DEFAULT 50 CHECK(relation BETWEEN 0 AND 100),trade_until INTEGER NOT NULL DEFAULT 0,last_contact_at INTEGER NOT NULL DEFAULT 0,updated_at INTEGER NOT NULL,PRIMARY KEY(kingdom_a,kingdom_b),CHECK(kingdom_a<kingdom_b));
CREATE TABLE diplomacy_offers(id INTEGER PRIMARY KEY,from_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,to_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,kind TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending',message TEXT NOT NULL DEFAULT '',created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL);
CREATE INDEX diplomacy_offers_inbox ON diplomacy_offers(to_id,status,created_at);
CREATE TABLE royal_messages(id INTEGER PRIMARY KEY,from_kingdom_id INTEGER REFERENCES kingdoms(id) ON DELETE SET NULL,to_kingdom_id INTEGER REFERENCES kingdoms(id) ON DELETE CASCADE,category TEXT NOT NULL,text TEXT NOT NULL,ts INTEGER NOT NULL);
CREATE INDEX royal_messages_feed ON royal_messages(to_kingdom_id,ts DESC);
CREATE TABLE research(kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id) ON DELETE CASCADE,technology_id TEXT NOT NULL,completed_at INTEGER NOT NULL,PRIMARY KEY(kingdom_id,technology_id));
CREATE TABLE research_queue(kingdom_id INTEGER PRIMARY KEY REFERENCES kingdoms(id) ON DELETE CASCADE,technology_id TEXT NOT NULL,started_at INTEGER NOT NULL,finish_at INTEGER NOT NULL);

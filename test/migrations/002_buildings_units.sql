CREATE TABLE buildings(territory_id INTEGER NOT NULL REFERENCES territories(id),type TEXT NOT NULL,level INTEGER NOT NULL,PRIMARY KEY(territory_id,type));
CREATE TABLE build_queue(id INTEGER PRIMARY KEY,kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id),territory_id INTEGER NOT NULL,type TEXT NOT NULL,to_level INTEGER NOT NULL,finish_at INTEGER NOT NULL);
CREATE TABLE recruit_queue(id INTEGER PRIMARY KEY,kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id),territory_id INTEGER NOT NULL,unit TEXT NOT NULL,count INTEGER NOT NULL,finish_at INTEGER NOT NULL);
CREATE TABLE units(kingdom_id INTEGER NOT NULL REFERENCES kingdoms(id),territory_id INTEGER NOT NULL,unit TEXT NOT NULL,count INTEGER NOT NULL,PRIMARY KEY(kingdom_id,territory_id,unit));
CREATE TABLE audit(id INTEGER PRIMARY KEY,ts INTEGER,kingdom_id INTEGER,action TEXT,detail TEXT);

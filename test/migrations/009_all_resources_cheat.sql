-- Persist the all-resources cheat and the exact balance to restore when disabled.
ALTER TABLE kingdoms ADD COLUMN cheat_resources INTEGER NOT NULL DEFAULT 0;
ALTER TABLE kingdoms ADD COLUMN cheat_resources_restore TEXT;

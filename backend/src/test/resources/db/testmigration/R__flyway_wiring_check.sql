-- Test-only migration. It proves that Flyway runs on startup before the first real
-- migration exists in src/main/resources/db/migration (Phase 1, step 3).
-- Repeatable (R__), so it never takes a version number from the real migrations.
CREATE TABLE IF NOT EXISTS flyway_wiring_check (id integer PRIMARY KEY);

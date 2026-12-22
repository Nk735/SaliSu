import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const cleanupMigration = readFile(
  new URL(
    "../supabase/migrations/20261222221100_phase5_account_trip_cleanup.sql",
    import.meta.url,
  ),
  "utf8",
);
const tripGuardMigration = readFile(
  new URL(
    "../supabase/migrations/20261222170000_phase1_security.sql",
    import.meta.url,
  ),
  "utf8",
);

test("account deletion cleans trip activity before cascades without weakening manual trip deletion guard", async () => {
  const [cleanupSql, guardSql] = await Promise.all([
    cleanupMigration,
    tripGuardMigration,
  ]);

  assert.match(
    cleanupSql,
    /create trigger on_auth_user_deleted_cleanup_trip_activity\s+before delete on auth\.users/i,
  );
  assert.match(
    cleanupSql,
    /delete from public\.trip_requests r\s+using public\.trips t\s+where r\.trip_id = t\.id\s+and t\.driver_id = old\.id/i,
  );
  assert.match(
    cleanupSql,
    /delete from public\.car_invites i\s+using public\.trips t\s+where i\.trip_id = t\.id\s+and t\.driver_id = old\.id/i,
  );
  assert.match(
    guardSql,
    /if exists \(select 1 from public\.trip_requests where trip_id = old\.id\)\s+or exists \(select 1 from public\.car_invites where trip_id = old\.id\) then\s+raise exception 'Non puoi eliminare un tragitto con richieste o inviti'/i,
  );
});

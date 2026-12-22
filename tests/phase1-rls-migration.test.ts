import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = readFile(
  new URL(
    "../supabase/migrations/20261222170000_phase1_security.sql",
    import.meta.url,
  ),
  "utf8",
);

test("fuel price writes are limited to the service role", async () => {
  const sql = await migration;
  assert.match(
    sql,
    /alter table public\.fuel_prices enable row level security/i,
  );
  assert.match(sql, /grant select on public\.fuel_prices to authenticated/i);
  assert.match(
    sql,
    /grant select,\s*insert,\s*update,\s*delete on public\.fuel_prices to service_role/i,
  );
  assert.match(
    sql,
    /revoke all on public\.fuel_prices from public,\s*anon,\s*authenticated/i,
  );
});

test("profile and trip reads require authenticated users", async () => {
  const sql = await migration;
  assert.match(
    sql,
    /create policy "profiles readable" on public\.profiles\s+for select to authenticated using \(auth\.uid\(\) is not null\)/i,
  );
  assert.match(
    sql,
    /create policy "trips readable" on public\.trips\s+for select to authenticated using \(auth\.uid\(\) is not null\)/i,
  );
});

test("trip request writes no longer use direct create and update policies", async () => {
  const sql = await migration;
  assert.match(
    sql,
    /drop policy if exists "requests create" on public\.trip_requests/i,
  );
  assert.match(
    sql,
    /drop policy if exists "requests update" on public\.trip_requests/i,
  );
});

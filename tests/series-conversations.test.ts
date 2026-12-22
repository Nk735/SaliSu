import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = readFile(
  new URL(
    "../supabase/migrations/20261222222200_phase6_series_conversations.sql",
    import.meta.url,
  ),
  "utf8",
);
const myTrips = readFile(
  new URL("../src/components/profile/MyTrips.tsx", import.meta.url),
  "utf8",
);

test("series conversations are unique per participant pair and retain existing chat data", async () => {
  const sql = await migration;

  assert.match(
    sql,
    /add column if not exists recurrence_group_id uuid/i,
  );
  assert.match(
    sql,
    /create unique index conversations_one_per_series_pair[\s\S]*?on public\.conversations[\s\S]*?recurrence_group_id[\s\S]*?least\(participant_ids\[1\], participant_ids\[2\]\)[\s\S]*?greatest\(participant_ids\[1\], participant_ids\[2\]\)/i,
  );
  assert.match(
    sql,
    /update public\.messages messages[\s\S]*?set conversation_id = conversation_map\.keeper_id/i,
  );
  assert.match(
    sql,
    /insert into public\.conversation_reads[\s\S]*?on conflict \(conversation_id, user_id\) do update/i,
  );
});

test("cancelling one occurrence leaves other series runs available", async () => {
  const [sql, component] = await Promise.all([migration, myTrips]);
  const requestSeriesFunction = sql.split(
    "create or replace function public.request_trip_series",
  )[1]?.split("create or replace function public.accept_trip_request")[0];

  assert.ok(requestSeriesFunction);
  assert.match(
    requestSeriesFunction,
    /and t\.status = 'active'\s+and t\.departure_at > now\(\)/i,
  );
  assert.doesNotMatch(requestSeriesFunction, /series_trip\.status <> 'active'/i);
  assert.match(
    sql,
    /if new\.status in \('cancelled', 'completed'\)[\s\S]*?create trigger reanchor_series_conversations_after_terminal_trip[\s\S]*?after update of status on public\.trips/i,
  );
  assert.match(
    component,
    /async function remove\(trip:DriverTrip\)[\s\S]*?\.eq\("id",trip\.id\)/,
  );
  assert.match(
    component,
    /async function removeSeries\(group:DriverTripGroup\)[\s\S]*?\.in\("id",ids\)/,
  );
});

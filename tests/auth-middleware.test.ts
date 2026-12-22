import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const middleware = readFile(
  new URL("../src/lib/supabase/middleware.ts", import.meta.url),
  "utf8",
);

test("authenticated users can stay on the reset-password page", async () => {
  const source = await middleware;

  assert.match(source, /const resetPasswordPage = path === "\/reset-password";/);
  assert.match(source, /if \(user && authPage && !resetPasswordPage\)/);
});

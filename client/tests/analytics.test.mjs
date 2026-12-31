import test from "node:test";
import assert from "node:assert/strict";
import { EVENTS, clean, pageOf, track } from "../src/analytics.js";
import { allows, PREFERENCE } from "../src/consent.js";
test("only registered events and parameters leave the browser", () => {
  assert.equal(clean("made_up", { a: 1 }), null);
  assert.deepEqual(
    clean("search", { results: 3, search_term: "Ada Lovelace" }),
    { results: 3 },
  );
  assert.deepEqual(clean("view_item", { item_id: "ada@example.test" }), {});
  const allowed = new Set(Object.values(EVENTS).flat());
  for (const word of [
    "email",
    "name",
    "user_id",
    "phone",
    "token",
    "search_term",
    "photo",
  ])
    assert.equal(allowed.has(word), false);
});
test("page names never carry an id, a username or a search text", () => {
  assert.deepEqual(pageOf("/", ""), { path: "/", title: "Ana sayfa" });
  assert.equal(pageOf("/", "#vehicle/00000000-0000").path, "/vehicle");
  assert.equal(pageOf("/", "#catalog?q=ada%40example.test").path, "/catalog");
  assert.equal(pageOf("/u/ada", "").path, "/u");
  assert.equal(pageOf("/tr/collectors/ada", "").path, "/tr/collectors");
  assert.equal(pageOf("/en/years/2026", "").path, "/en/years/2026");
  for (const hash of [
    "#admin",
    "#admin-users",
    "#community-moderation",
    "#sss",
    "#constructor",
  ])
    assert.equal(pageOf("/", hash), null);
});
test("without settings and consent nothing is sent", () => {
  assert.equal(track("login"), false);
  assert.equal(allows("analytics", 1), false);
});
test("only convenience storage depends on the preference consent", () => {
  for (const key of [
    "hotcollect-theme",
    "hotcollect-page-size",
    "hotcollect-guide-Loose",
  ])
    assert.ok(PREFERENCE.test(key));
  for (const key of [
    "hotcollect-ai-trial-consent",
    "hotcollect-saved-abc",
    "hotcollect-last-catalog",
  ])
    assert.ok(!PREFERENCE.test(key));
});

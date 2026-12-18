import test from "node:test";
import assert from "node:assert/strict";
import {
  fieldValue,
  differs,
  preferenceKey,
  readPreference,
  cleanCatalogFilters,
} from "../src/collectorTools.js";
test("comparison preserves absent, null, empty and literal values", () => {
  const items = [
    { catalog: {} },
    { catalog: { sku: null } },
    { catalog: { sku: "" } },
    { catalog: { sku: "0" } },
  ];
  assert.equal(new Set(items.map((i) => fieldValue(i.catalog, "sku"))).size, 4);
  assert.equal(fieldValue({ release_year: 2010 }, "release_year"), "2010");
  assert.equal(differs(items, "sku"), true);
  assert.equal(
    differs(
      [{ catalog: { sku: null } }, { catalog: { sku: "Bilinmiyor" } }],
      "sku",
    ),
    true,
  );
  assert.equal(
    differs([{ catalog: { sku: null } }, { catalog: { sku: null } }], "sku"),
    false,
  );
});
test("preferences do not cross accounts and unavailable storage is harmless", () => {
  assert.notEqual(
    preferenceKey({ email: "a@example.test" }, "welcome"),
    preferenceKey({ email: "b@example.test" }, "welcome"),
  );
  assert.equal(
    preferenceKey({ email: "a@example.test" }, "welcome").includes("@"),
    false,
  );
  assert.deepEqual(readPreference("missing", []), []);
});

test("clearing wishlist and year omits optional typed API parameters while preserving other filters", () => {
  let filters = cleanCatalogFilters({
    wishlist: "true",
    year: "2025",
    brand: "Honda",
  });
  assert.equal(new URLSearchParams(filters).get("wishlist"), "true");
  filters = cleanCatalogFilters({ ...filters, wishlist: "" });
  assert.equal(new URLSearchParams(filters).has("wishlist"), false);
  assert.deepEqual(filters, { year: "2025", brand: "Honda" });
  filters = cleanCatalogFilters({ ...filters, year: "" });
  assert.deepEqual(filters, { brand: "Honda" });
  assert.deepEqual(
    cleanCatalogFilters({
      wishlist: "false",
      year: "",
      q: "ignored",
      sort: "name",
    }),
    {},
  );
});

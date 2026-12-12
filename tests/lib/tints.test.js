import { test } from "node:test";
import assert from "node:assert/strict";
import { tints } from "../../mods/deploys/lib/tints.js";

/** As many made-up services as there are tints, and one more */
const SERVICES = ["atlas", "beacon", "cedar", "delta", "ember", "fjord", "garnet", "harbor", "iris", "juniper",
  "kestrel", "lumen", "maple", "nimbus", "onyx", "pebble"];

test("services keep distinct, stable colors", () => {
  const colors = tints(["storefront", "storefront-proxy", "storefront"]);
  assert.equal(colors.size, 2);
  assert.notEqual(colors.get("storefront"), colors.get("storefront-proxy"));
  assert.equal(tints(["storefront"]).get("storefront"), tints(["storefront"]).get("storefront"));
  assert.equal(tints(["Storefront"]).get("Storefront"), tints(["storefront"]).get("storefront"), "case aside");
});

test("up to fifteen services never share a color, and the sixteenth shares one", () => {
  const fifteen = tints(SERVICES.slice(0, 15));
  assert.equal(new Set(fifteen.values()).size, 15);
  const sixteen = tints(SERVICES);
  assert.equal(sixteen.size, 16);
  assert.equal(new Set(sixteen.values()).size, 15);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { Icon, icon } from "../../mods/deploys/config.js";
import { readSettings } from "../../mods/deploys/lib/settings.js";
import { empty } from "../../mods/deploys/parts/empty.js";
import { THEME } from "../fixtures/theme.js";
import { texts } from "../fixtures/tree.js";

/** @param {any} drawn */
const iconOf = (drawn) => drawn.$children[0].$args[0];

test("with nothing deployed, the list names the window and the branches whose merges count", () => {
  const drawn = empty(THEME, readSettings({}), "the last hour", null);
  assert.deepEqual(texts(drawn), ["Nothing deployed in the last hour", "Your merges into dev and main show here."]);
  assert.equal(iconOf(drawn), icon(Icon.ROCKET));
  const three = readSettings({ environments: [{ branch: "dev", name: "staging" }, { branch: "rc", name: "preview" },
    { branch: "main", name: "production", from: "rc" }] });
  assert.equal(texts(empty(THEME, three, "the last day", null)).at(-1),
    "Your merges into dev and rc and main show here.");
});

test("when the read failed and nothing was read before, the list says it cannot read and why", () => {
  const drawn = empty(THEME, readSettings({}), "the last hour", "HTTP 502");
  assert.deepEqual(texts(drawn), ["Can't read your deploys", "HTTP 502"]);
  assert.equal(iconOf(drawn), icon(Icon.CIRCLE_DASHED));
});

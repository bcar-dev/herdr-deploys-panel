import { test } from "node:test";
import assert from "node:assert/strict";
import { keycap, tooltip } from "../../mods/deploys/parts/tooltip.js";
import { THEME } from "../fixtures/theme.js";
import { last, texts } from "../fixtures/tree.js";

/**
 * A tooltip's card and the box inside it
 * @param {{ label: string, caps?: string[], onBar?: boolean }} tip
 */
function draw({ label, caps = [], onBar = false }) {
  const card = /** @type {any} */ (tooltip(THEME, { label, caps, onBar }));
  return { card, box: card.$children[0] };
}

test("a key is drawn as a keycap with its name", () => {
  const cap = /** @type {any} */ (keycap(THEME, "R"));
  assert.deepEqual(texts(cap), ["R"]);
  assert.deepEqual([last(cap, "bg"), last(cap, "border_color")], [THEME.raised, THEME.border]);
});

test("a one-line tooltip shows its keys at its end", () => {
  const { box } = draw({ label: "Reload", caps: ["R"] });
  assert.deepEqual(texts(box), ["Reload", "R"]);
  assert.equal(box.$children.length, 2);
  assert.equal(draw({ label: "Reload" }).box.$children.length, 1, "no keys, no room for them");
});

test("a tooltip of several lines shows each on its own line", () => {
  const { box } = draw({ label: "Live logs: env:staging service:storefront-*\nClick Failed to start an agent",
    caps: ["R"] });
  assert.deepEqual(box.$children.map((/** @type {any} */ line) => texts(line)), [
    ["Live logs: env:staging service:storefront-*"], ["Click Failed to start an agent"]]);
  assert.ok(!texts(box).includes("R"), "a text of several lines shows no keys");
});

test("a top-bar button's tooltip is on the background's color, and the panel's on the popover's", () => {
  assert.equal(last(draw({ label: "Reload", onBar: true }).box, "bg"), THEME.background);
  assert.equal(last(draw({ label: "Reload" }).box, "bg"), THEME.popover);
});

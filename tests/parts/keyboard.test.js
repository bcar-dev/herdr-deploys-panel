import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, stub } from "herdr";
import { HOVER_FOCUS_MS } from "../../mods/deploys/parts/keyboard.js";
import { DeployPanel } from "../../mods/deploys/parts/panel.js";
import { clock, fakeContext } from "../fixtures/context.js";
import { THEME } from "../fixtures/theme.js";
import { fire } from "../fixtures/tree.js";

/** @type {any} */
let context;
/** @type {DeployPanel} */
let panel;
beforeEach(() => {
  reset();
  clock.start();
  context = fakeContext();
  panel = new DeployPanel({}, context, () => ({}));
  stub.focused = () => ({ pane: "p1", terminal: "t1" });
});
afterEach(() => clock.stop());

/** @param {boolean} hovered */
const hover = (hovered) => fire(/** @type {any} */ (panel.render(THEME)), "on_hover", hovered, context);

test("the panel takes the keyboard once the pointer rests on it, and gives it back to the pane when it leaves", () => {
  hover(true);
  assert.equal(panel.focus.is_focused(), false);
  context.wait(HOVER_FOCUS_MS);
  assert.equal(panel.focus.is_focused(), true);
  hover(false);
  assert.deepEqual(recorded.ran, [["pane.focus", { pane: "p1" }]]);
});

test("a pointer that only crosses the panel takes nothing", () => {
  hover(true);
  hover(false);
  context.wait(HOVER_FOCUS_MS);
  assert.equal(panel.focus.is_focused(), false);
  assert.deepEqual(recorded.ran, []);
});

test("the keyboard goes back to a terminal shown without a pane, and nowhere when there is none", () => {
  panel.focus.focus();
  stub.focused = () => null;
  hover(false);
  assert.deepEqual(recorded.ran, []);
  stub.focused = () => ({ pane: null, terminal: "t1" });
  hover(false);
  assert.deepEqual(recorded.ran, [["pane.focus", { terminal: "t1" }]]);
});

test("the open display options keep the keyboard where it is", () => {
  panel.options.setOpen(true, context);
  hover(true);
  context.wait(HOVER_FOCUS_MS);
  assert.equal(panel.focus.is_focused(), false);
  panel.focus.focus();
  hover(false);
  assert.deepEqual(recorded.ran, []);
});

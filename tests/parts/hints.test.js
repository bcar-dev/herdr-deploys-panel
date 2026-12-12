import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { div } from "gpui-kit";
import { BAR_TOOLTIP_DELAY_MS, Hints, TOOLTIP_DELAY_MS } from "../../mods/deploys/parts/hints.js";
import { clock, fakeContext } from "../fixtures/context.js";
import { THEME } from "../fixtures/theme.js";
import { calls, fire, last, texts } from "../fixtures/tree.js";

/** For this long after a tooltip hides, the next shows at once */
const WARM_MS = 500;

/** @type {any} */
let context;
beforeEach(() => {
  clock.start();
  context = fakeContext();
});
afterEach(() => clock.stop());

/**
 * Draws two controls and returns them, as a render would
 * @param {Hints} hints
 * @param {import("../../mods/deploys/parts/hints.js").HintOptions} [options] the first control's
 */
function draw(hints, options = { caps: ["R"] }) {
  hints.begin();
  const controls = { a: hints.on(THEME, div().id("a"), "a", "First", options),
    b: hints.on(THEME, div().id("b"), "b", "Second") };
  hints.end();
  return /** @type {{ a: any, b: any }} */ (controls);
}

/** @param {any} control */
const anchorOf = (control) => control.$children.at(-1);
/**
 * Fires a control's handler with the context
 * @param {any} control
 * @param {string} handler
 * @param {unknown[]} values
 */
const on = (control, handler, ...values) => fire(control, handler, ...values, context);
/** Puts the pointer on a control and rests it there until its tooltip shows @param {any} control */
function rest(control) {
  on(control, "on_hover", true);
  on(control, "on_mouse_move", {});
  context.wait(TOOLTIP_DELAY_MS);
}

test("the first tooltip waits a second of rest, then shows below its control", () => {
  const hints = new Hints();
  let { a } = draw(hints);
  on(a, "on_hover", true);
  on(a, "on_mouse_move", {});
  context.wait(TOOLTIP_DELAY_MS - 1);
  assert.equal(hints.shown, null);
  context.wait(1);
  assert.equal(hints.shown, "a");
  assert.equal(context.notified, 1);
  ({ a } = draw(hints));
  assert.equal(anchorOf(a).$kind, "Popup");
  assert.deepEqual(texts(anchorOf(a).$content), ["First", "R"]);
});

test("moving on while the tooltip waits does not start the wait again", () => {
  const hints = new Hints();
  const { a } = draw(hints);
  on(a, "on_mouse_move", {});
  context.wait(TOOLTIP_DELAY_MS / 2);
  on(a, "on_mouse_move", {});
  assert.equal(context.timers.length, 1);
  context.wait(TOOLTIP_DELAY_MS / 2);
  assert.equal(hints.shown, "a");
  on(a, "on_mouse_move", {});
  assert.equal(context.notified, 1, "moving on a shown tooltip changes nothing");
});

test("while one shows, and half a second after, the next control's shows at once", () => {
  const hints = new Hints();
  const { a, b } = draw(hints);
  rest(a);
  on(b, "on_mouse_move", {});
  assert.equal(hints.shown, "b", "another shows");
  on(b, "on_hover", false);
  context.wait(WARM_MS - 1);
  on(a, "on_mouse_move", {});
  assert.equal(hints.shown, "a", "one has just hidden");
  on(a, "on_hover", false);
  context.wait(WARM_MS);
  on(b, "on_mouse_move", {});
  assert.equal(hints.shown, null, "past the half second, the wait starts again");
  context.wait(TOOLTIP_DELAY_MS);
  assert.equal(hints.shown, "b");
});

test("leaving before the second ends cancels the wait", () => {
  const hints = new Hints();
  const { a } = draw(hints);
  on(a, "on_mouse_move", {});
  context.wait(TOOLTIP_DELAY_MS / 2);
  on(a, "on_hover", false);
  context.wait(TOOLTIP_DELAY_MS);
  assert.equal(hints.shown, null);
  assert.equal(context.notified, 0, "leaving a control with no tooltip draws nothing");
});

test("a press hides the tooltip until the pointer leaves the control", () => {
  const hints = new Hints();
  const { a } = draw(hints);
  rest(a);
  on(a, "on_mouse_down:left", {});
  assert.equal(hints.shown, null);
  on(a, "on_mouse_move", {});
  context.wait(TOOLTIP_DELAY_MS);
  assert.equal(hints.shown, null);
  on(a, "on_hover", false);
  on(a, "on_mouse_move", {});
  context.wait(TOOLTIP_DELAY_MS);
  assert.equal(hints.shown, "a");
});

test("a press also ends the moment the next tooltip shows at once", () => {
  const hints = new Hints();
  const { a, b } = draw(hints);
  rest(a);
  on(a, "on_mouse_down:left", {});
  on(b, "on_mouse_move", {});
  assert.equal(hints.shown, null);
});

test("a control that stops its own presses hides the tooltip of the control under the pointer", () => {
  const hints = new Hints();
  const { a } = draw(hints);
  hints.press(context);
  assert.equal(context.notified, 0, "nothing is under the pointer");
  rest(a);
  hints.press(context);
  assert.equal(hints.shown, null);
  on(a, "on_mouse_move", {});
  assert.equal(hints.shown, null, "it stays hidden until the pointer leaves");
});

test("the control's own hover handler hears every hover", () => {
  const hints = new Hints();
  /** @type {boolean[]} */
  const heard = [];
  const { a } = draw(hints, { hover: (hovered) => heard.push(hovered) });
  on(a, "on_hover", true);
  on(a, "on_hover", false);
  assert.deepEqual(heard, [true, false]);
});

test("a control that is no longer drawn takes its tooltip, or its wait, with it", () => {
  const hints = new Hints();
  const { a, b } = draw(hints);
  rest(a);
  on(b, "on_hover", true);
  hints.begin();
  hints.on(THEME, div().id("b"), "b", "Second");
  hints.end();
  assert.equal(hints.shown, null);
  const waiting = new Hints();
  const drawn = draw(waiting);
  on(drawn.a, "on_mouse_move", {});
  waiting.begin();
  waiting.end();
  context.wait(TOOLTIP_DELAY_MS);
  assert.equal(waiting.shown, null);
});

test("a control with no label shows no tooltip", () => {
  const hints = new Hints();
  hints.begin();
  let silent = /** @type {any} */ (hints.on(THEME, div().id("c"), "c", ""));
  hints.end();
  on(silent, "on_mouse_move", {});
  context.wait(TOOLTIP_DELAY_MS);
  hints.begin();
  silent = hints.on(THEME, div().id("c"), "c", "");
  assert.equal(anchorOf(silent).$content, null);
});

test("the anchor lies over the control, out of the layout's flow", () => {
  const { a } = draw(new Hints());
  const names = anchorOf(a).$calls.map((/** @type {[string]} */ [name]) => name);
  for (const name of ["absolute", "size_full", "anchor"]) assert.ok(names.includes(name), name);
  assert.equal(calls(anchorOf(a), "anchor")[0][0], "top_center");
  assert.ok(a.$calls.some((/** @type {[string]} */ [name]) => name === "relative"));
});

test("a top-bar button's tooltip waits 0.75 s and shows on the background's color", () => {
  /** The card's box, inside the gap the card leaves above it @param {any} control */
  const box = (control) => anchorOf(control).$content.$children[0];
  const bar = new Hints({ onBar: true });
  let { a } = draw(bar);
  on(a, "on_mouse_move", {});
  context.wait(BAR_TOOLTIP_DELAY_MS - 1);
  assert.equal(bar.shown, null);
  context.wait(1);
  assert.equal(bar.shown, "a");
  ({ a } = draw(bar));
  assert.equal(last(box(a), "bg"), THEME.background);
  const panel = new Hints();
  ({ a } = draw(panel));
  rest(a);
  ({ a } = draw(panel));
  assert.equal(last(box(a), "bg"), THEME.popover);
});

test("a tooltip can wait for any delay given", () => {
  const hints = new Hints({ delay: 200 });
  const { a } = draw(hints);
  on(a, "on_mouse_move", {});
  context.wait(200);
  assert.equal(hints.shown, "a");
});

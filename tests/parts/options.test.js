import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { reset, shared } from "herdr";
import { Icon, icon } from "../../mods/deploys/config.js";
import { Hints } from "../../mods/deploys/parts/hints.js";
import { ElementId } from "../../mods/deploys/parts/ids.js";
import { OPTIONS_CAPS, WINDOWS, WindowOptions, nearestTick } from "../../mods/deploys/parts/options.js";
import { readSettings } from "../../mods/deploys/lib/settings.js";
import { chooseWindow, settingsIn } from "../../mods/deploys/store.js";
import { clock, fakeContext } from "../fixtures/context.js";
import { NOW } from "../fixtures/merges.js";
import { StoreKey } from "../fixtures/store.js";
import { THEME } from "../fixtures/theme.js";
import { byId, elements, fire, last, texts, tipOf } from "../fixtures/tree.js";

/** @type {any} */
let context;
beforeEach(() => {
  reset();
  clock.start(NOW);
  context = fakeContext();
});
afterEach(() => clock.stop());

/**
 * Display options whose window starts at `minutes` and follows the slider, as the panel's does, with their reloads
 * and their reads of the settings counted
 * @param {number} [minutes]
 */
function optionsOf(minutes = 180) {
  const hints = new Hints();
  /** @type {any[]} */
  const reloads = [];
  const shown = () => readSettings(settingsIn({ window_minutes: minutes })).windowMinutes;
  let reads = 0;
  const options = new WindowOptions(hints, () => { reads += 1; return shown(); }, (later) => reloads.push(later));
  const draw = () => {
    hints.begin();
    const drawn = /** @type {any} */ (options.render(THEME, shown()));
    hints.end();
    return drawn;
  };
  return { options, hints, reloads, draw, slider: /** @type {any} */ (options.slider), reads: () => reads };
}

/**
 * Moves the slider to a tick, as a drag does
 * @param {any} slider
 * @param {number} tick
 */
function move(slider, tick) {
  slider.set_value(tick);
  slider.$handlers.change(tick, context);
}

/**
 * Moves the slider through these ticks, then lets it go
 * @param {any} slider
 * @param {number[]} ticks
 */
function drag(slider, ticks) {
  for (const tick of ticks) move(slider, tick);
  slider.$handlers.release(ticks.at(-1), context);
}

test("the slider's stops are half an hour to a day, each about twice the last", () => {
  assert.deepEqual(WINDOWS, [30, 60, 120, 180, 360, 720, 1440]);
  const { slider } = optionsOf();
  assert.deepEqual(slider.$options, { min: 0, max: 6, step: 1 });
});

test("a window between two stops sits on the nearer one, on the log scale", () => {
  assert.deepEqual([5, 30, 45, 90, 180, 250, 260, 1000, 5000].map(nearestTick), [0, 0, 1, 2, 3, 3, 4, 5, 6]);
});

test("the button is a ringed display glyph whose tooltip names Shift V, and it brightens under the pointer", () => {
  const { options, hints, draw } = optionsOf();
  const button = byId(draw(), ElementId.OPTIONS);
  assert.deepEqual(button.$children[0].$args, [icon(Icon.DISPLAY)]);
  assert.deepEqual([last(button, "border_color"), last(button.$children[0], "text_color")],
    [THEME.border, THEME.muted]);
  assert.deepEqual(tipOf(hints, draw, ElementId.OPTIONS), ["Show display options", ...OPTIONS_CAPS]);
  fire(button, "on_hover", true, context);
  fire(button, "on_hover", true, context);
  assert.deepEqual([options.hovered, context.notified], [true, 1]);
  assert.equal(last(byId(draw(), ElementId.OPTIONS).$children[0], "text_color"), THEME.foreground);
});

test("the card shows only while open, opened on the window the list shows, and the button stays bright", () => {
  const { options, hints, draw, slider } = optionsOf();
  assert.equal(draw().$content, null);
  slider.set_value(0);
  chooseWindow(720);
  fire(draw(), "on_open_change", true, context);
  assert.deepEqual([options.open, slider.value(), context.notified], [true, 5, 1]);
  const drawn = draw();
  assert.deepEqual(texts(drawn.$content), ["Window", "12 hours", "30m", "1h", "2h", "3h", "6h", "12h", "24h"]);
  assert.equal(last(byId(drawn, ElementId.OPTIONS).$children[0], "text_color"), THEME.foreground);
  assert.deepEqual(tipOf(hints, draw, ElementId.OPTIONS), [], "no tooltip over the open card");
  options.toggle(context);
  assert.equal(draw().$content, null);
});

test("the stop the slider is on has the bright tick and label, and the groove fills to it in accent", () => {
  const { options, draw } = optionsOf(60);
  options.toggle(context);
  const card = elements(draw().$content);
  const groove = card.find((element) => element.$kind === "SliderIndicator");
  const [fill, thumb, shellThumb] = groove.$children;
  assert.deepEqual([last(groove, "bg"), last(fill, "bg"), last(fill, "w")],
    [THEME.border, THEME.accent, `${100 / 6}%`]);
  assert.deepEqual([last(thumb, "left"), last(thumb, "bg")], [`${100 / 6}%`, THEME.foreground]);
  assert.deepEqual([shellThumb.$kind, last(shellThumb, "size")], ["SliderThumb", 0], "the shell's thumb only drags");
  const labels = card.filter((element) => element.$children.length === 2 && typeof element.$children[1] === "string");
  assert.deepEqual(labels.map((label) => last(label, "text_color")),
    [THEME.dim, THEME.foreground, THEME.dim, THEME.dim, THEME.dim, THEME.dim, THEME.dim]);
});

test("the thumb stands on a stop, never between two, wherever the pointer is", () => {
  const { draw, slider } = optionsOf();
  const thumbAt = () => last(elements(draw().$content)
    .find((element) => element.$kind === "SliderIndicator").$children[1], "left");
  fire(draw(), "on_open_change", true, context);
  assert.equal(thumbAt(), "50%");
  for (const [tick, at] of [[0, "0%"], [4, `${400 / 6}%`], [6, "100%"]]) {
    move(slider, /** @type {number} */ (tick));
    assert.equal(thumbAt(), at);
  }
});

test("moving the slider keeps each stop's window as it passes, and letting it go reads the merges again once", () => {
  const { reloads, slider } = optionsOf();
  move(slider, 4);
  assert.equal(shared(StoreKey.WINDOW), 360);
  drag(slider, [5, 6]);
  assert.equal(shared(StoreKey.WINDOW), 1440);
  assert.deepEqual(reloads, [context]);
  assert.deepEqual(settingsIn({ part: "panel", block: "top", window_minutes: 180, owners: ["example"] }),
    { window_minutes: 1440, owners: ["example"] }, "the button's reads and every list take the chosen window");
});

test("letting go on a narrower window, or back on the one it started from, reads nothing", () => {
  const { reloads, slider } = optionsOf();
  drag(slider, [2, 1]);
  assert.equal(shared(StoreKey.WINDOW), 60);
  drag(slider, [3, 2, 1]);
  assert.deepEqual([shared(StoreKey.WINDOW), reloads], [60, []]);
});

test("letting go of a slider that did not move reads nothing", () => {
  const { options, reloads, slider } = optionsOf();
  options.toggle(context);
  drag(slider, [3]);
  assert.deepEqual([shared(StoreKey.WINDOW), reloads], [null, []]);
});

test("a drag reads the settings once as the card opens and once as it starts, not on each pixel", () => {
  const { options, slider, reads } = optionsOf();
  options.toggle(context);
  assert.equal(reads(), 1);
  for (const tick of [4, 4, 4, 5, 5, 6]) move(slider, tick);
  slider.$handlers.release(6, context);
  assert.deepEqual([reads(), shared(StoreKey.WINDOW)], [2, 1440]);
});

test("without a window chosen, the settings are the props but part and block", () => {
  assert.deepEqual(settingsIn({ part: "panel", block: "top", window_minutes: 180 }), { window_minutes: 180 });
  assert.deepEqual(settingsIn(null), {});
});

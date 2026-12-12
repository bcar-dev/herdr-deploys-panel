import { test } from "node:test";
import assert from "node:assert/strict";
import { Halo, Icon, Palette, icon } from "../../mods/deploys/config.js";
import { logo } from "../../mods/deploys/parts/logo.js";
import { LIGHT_THEME, THEME } from "../fixtures/theme.js";
import { calls, elements, last } from "../fixtures/tree.js";

/**
 * The rocket's layers, by their icon
 * @param {any} drawn
 */
function layers(drawn) {
  return Object.fromEntries(elements(drawn).filter((element) => element.$kind === "svg")
    .map((layer) => [layer.$args[0], layer]));
}

/**
 * The elements that loop their opacity, by the loop's period
 * @param {any} drawn
 */
function pulses(drawn) {
  return elements(drawn).flatMap((element) => calls(element, "loop")
    .map(([, loop]) => /** @type {any} */ (loop).period));
}

test("the rocket is a white body with a red flame and a yellow core, whatever the theme", () => {
  const dark = layers(logo(THEME, { shown: true, running: false }));
  assert.equal(last(dark[icon(Icon.ROCKET_BODY)], "text_color"), THEME.foreground);
  assert.equal(last(dark[icon(Icon.ROCKET_FLAME)], "text_color"), Palette.FLAME.dark);
  assert.equal(last(dark[icon(Icon.ROCKET_CORE)], "text_color"), Palette.FLAME_CORE.dark);
  const light = layers(logo(LIGHT_THEME, { shown: true, running: false }));
  assert.equal(last(light[icon(Icon.ROCKET_FLAME)], "text_color"), Palette.FLAME.light);
  assert.equal(last(light[icon(Icon.ROCKET_CORE)], "text_color"), Palette.FLAME_CORE.light);
});

test("the rocket brightens while the panel shows", () => {
  const hidden = /** @type {any} */ (logo(THEME, { shown: false, running: false }));
  const shown = /** @type {any} */ (logo(THEME, { shown: true, running: false }));
  assert.deepEqual([last(hidden.$children[0], "opacity"), last(hidden.$children[1], "opacity")], [0.85, 0.7]);
  assert.deepEqual([last(shown.$children[0], "opacity"), last(shown.$children[1], "opacity")], [1, 1]);
});

test("while a deploy runs, the flame pulses and a halo of fading discs glows around the rocket", () => {
  const still = logo(THEME, { shown: false, running: false });
  assert.deepEqual(pulses(still), []);
  const running = /** @type {any} */ (logo(THEME, { shown: false, running: true }));
  assert.deepEqual(pulses(running), [Halo.PULSE.period, 1200]);
  const discs = running.$children[0].$children;
  assert.deepEqual(discs.map((/** @type {any} */ disc) => last(disc, "bg")), Halo.COLORS.map((color) => `${color}1a`));
  assert.deepEqual(discs.map((/** @type {any} */ disc) => last(disc, "size")), [18, 20, 22, 24, 26]);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { isDark, themed, withAlpha } from "../../mods/deploys/lib/color.js";
import { Palette } from "../../mods/deploys/config.js";
import { LIGHT_THEME, THEME } from "../fixtures/theme.js";

test("a background is dark under half the luminance, and a color it cannot read counts as dark", () => {
  assert.equal(isDark(THEME.background), true);
  assert.equal(isDark(LIGHT_THEME.background), false);
  assert.equal(isDark("#fbfbfb80"), false);
  assert.equal(isDark("tomato"), true);
});

test("a fixed color takes its dark variant on a dark theme and its light one on a light theme", () => {
  assert.equal(themed(Palette.FAILED, THEME.background), Palette.FAILED.dark);
  assert.equal(themed(Palette.FAILED, LIGHT_THEME.background), Palette.FAILED.light);
  assert.equal(themed(undefined, THEME.background), null);
});

test("an alpha is added as two hex digits, kept between 0 and 1", () => {
  assert.equal(withAlpha("#ffd60a", 0.4), "#ffd60a66");
  assert.equal(withAlpha("#ffd60a80", 1), "#ffd60aff");
  assert.equal(withAlpha("#ffd60a", -1), "#ffd60a00");
  assert.equal(withAlpha("#ffd60a", 2), "#ffd60aff");
});

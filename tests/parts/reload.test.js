import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { Icon, Palette } from "../../mods/deploys/config.js";
import {
  Phase, RELOAD_MIN_MS, RESULT_MS, Reloading, phaseColor, reloadButton,
} from "../../mods/deploys/parts/reload.js";
import { ElementId } from "../../mods/deploys/parts/ids.js";
import { clock, fakeContext } from "../fixtures/context.js";
import { LIGHT_THEME, THEME } from "../fixtures/theme.js";
import { last } from "../fixtures/tree.js";

/** @type {any} */
let context;
beforeEach(() => {
  clock.start();
  context = fakeContext();
});
afterEach(() => clock.stop());

const succeeded = () => false;
const failedRead = () => true;

test("a quick reload still shows for a moment, then a check, then the arrows", async () => {
  const reloading = new Reloading();
  reloading.start(async () => {}, succeeded, context);
  assert.equal(reloading.phase, Phase.BUSY);
  await context.settle();
  context.wait(RELOAD_MIN_MS - 1);
  assert.equal(reloading.phase, Phase.BUSY);
  context.wait(1);
  assert.equal(reloading.phase, Phase.DONE);
  context.wait(RESULT_MS);
  assert.equal(reloading.phase, Phase.IDLE);
  assert.equal(context.notified, 3, "busy, done, then idle");
});

test("a slow reload shows how it ended as soon as it ends", async () => {
  const reloading = new Reloading();
  reloading.start(async () => { clock.advance(RELOAD_MIN_MS); }, succeeded, context);
  await context.settle();
  assert.equal(reloading.phase, Phase.DONE);
});

test("a reload whose read failed, or whose work threw, ends on a warning", async () => {
  const failing = new Reloading();
  failing.start(async () => { clock.advance(RELOAD_MIN_MS); }, failedRead, context);
  const throwing = new Reloading();
  throwing.start(async () => { throw new Error("offline"); }, succeeded, context);
  await context.settle();
  context.wait(RELOAD_MIN_MS);
  assert.deepEqual([failing.phase, throwing.phase], [Phase.FAILED, Phase.FAILED]);
});

test("a reload asked while one runs is dropped", async () => {
  const reloading = new Reloading();
  let runs = 0;
  reloading.start(async () => { runs += 1; }, succeeded, context);
  reloading.start(async () => { runs += 1; }, succeeded, context);
  await context.settle();
  assert.equal(runs, 1);
});

test("a reload started while the last one shows how it ended keeps its own look", async () => {
  const reloading = new Reloading();
  reloading.start(async () => {}, succeeded, context);
  await context.settle();
  context.wait(RELOAD_MIN_MS);
  assert.equal(reloading.phase, Phase.DONE);
  reloading.start(async () => {}, succeeded, context);
  context.wait(RESULT_MS);
  assert.equal(reloading.phase, Phase.BUSY, "the first reload's end does not hide the second");
});

test("a phase colors the button with the accent while busy, a fixed color at its end, and nothing at rest", () => {
  assert.equal(phaseColor(THEME, Phase.BUSY), THEME.accent);
  assert.equal(phaseColor(THEME, Phase.DONE), Palette.PASSED.dark);
  assert.equal(phaseColor(LIGHT_THEME, Phase.FAILED), Palette.WARNING.light);
  assert.equal(phaseColor(THEME, Phase.IDLE), null);
});

test("the button breathes while busy, and shows a check, a warning, then the arrows", () => {
  const glyph = (/** @type {string} */ name, /** @type {string} */ color) => ({ name, color });
  /** @param {string} phase @param {boolean} [hovered] */
  const draw = (phase, hovered = false) => /** @type {any} */ (reloadButton(THEME, { id: "r", phase, hovered, size: 26,
    glyph }));
  const busy = draw(Phase.BUSY);
  const halo = busy.$children.find((/** @type {any} */ child) => child.$id === ElementId.RELOAD_HALO);
  assert.equal(halo.$children.length, 4, "four rings");
  assert.equal(last(halo.$children[0], "border_color"), `${THEME.accent}66`);
  assert.deepEqual(busy.$children.at(-1), { name: Icon.REFRESH, color: THEME.accent });
  assert.deepEqual(draw(Phase.DONE).$children.at(-1), { name: Icon.CHECK, color: Palette.PASSED.dark });
  assert.equal(draw(Phase.FAILED).$children.at(-1).name, Icon.TRIANGLE_ALERT);
  const idle = draw(Phase.IDLE);
  assert.ok(!idle.$children.some((/** @type {any} */ child) => child.$id === ElementId.RELOAD_HALO));
  assert.deepEqual(idle.$children.at(-1), { name: Icon.REFRESH, color: THEME.muted });
  assert.deepEqual(last(idle, "border_color"), THEME.border);
  assert.deepEqual(draw(Phase.IDLE, true).$children.at(-1), { name: Icon.REFRESH, color: THEME.foreground });
});

import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, stub } from "herdr";
import { ElementId } from "../../mods/deploys/parts/ids.js";
import { DeployPanel } from "../../mods/deploys/parts/panel.js";
import { Phase, RELOAD_MIN_MS } from "../../mods/deploys/parts/reload.js";
import { data } from "../../mods/deploys/store.js";
import { clock, fakeContext } from "../fixtures/context.js";
import { NOW, githubDeploy, pullNode, searchAnswer } from "../fixtures/merges.js";
import { Question, asked, failed, json, shell } from "../fixtures/shell.js";
import { storeRead } from "../fixtures/store.js";
import { THEME } from "../fixtures/theme.js";
import { byId, fire, ids, last, styled, texts } from "../fixtures/tree.js";

/** The button's settings, which name the accounts and leave GitLab out, so a reload asks GitHub once */
const SETTINGS = Object.freeze({ owners: ["example"], gitlab: false });
const CLEAR = "#00000000";

/** @type {any} */
let context;
beforeEach(() => {
  reset();
  clock.start(NOW);
  context = fakeContext();
  stub.exec = shell({ [Question.MERGES]: json(searchAnswer([[pullNode()], []])) });
});
afterEach(() => clock.stop());

/**
 * The side panel, as its block draws it
 * @param {{ bare?: boolean }} [panelProps]
 * @param {any} [view] the view's context, which gives the panel its keyboard focus
 */
function panelOf(panelProps = {}, view = context) {
  return new DeployPanel(panelProps, view, () => ({ ...SETTINGS }));
}

/**
 * A key press as Herdr gives it, with every modifier up unless one is named
 * @param {string} key
 * @param {Record<string, boolean>} [held]
 */
const press = (key, held = {}) => ({ key, keystroke: key,
  modifiers: { shift: false, alt: false, control: false, platform: false, ...held } });

test("the panel is its header over the list of deploys, framed by a border on the theme's background", () => {
  storeRead([githubDeploy()]);
  const drawn = /** @type {any} */ (panelOf().render(THEME));
  assert.equal(drawn.$id, ElementId.PANEL);
  assert.deepEqual(texts(drawn).slice(0, 3), ["Deploys", "Deployed in the last hour", "1"]);
  assert.ok(ids(drawn).includes(ElementId.ROWS));
  assert.deepEqual([last(drawn, "border_color"), last(drawn, "bg")], [THEME.border, THEME.background]);
});

test("a panel the layout sheet frames has a clear edge, rounded to the sheet's corner, and no background", () => {
  const drawn = /** @type {any} */ (panelOf({ bare: true }).render(THEME));
  assert.deepEqual([last(drawn, "border_color"), last(drawn, "rounded_r"), last(drawn, "bg")], [CLEAR, 11, undefined]);
});

test("a press takes the keyboard, and the edge turns accent while the panel has it", () => {
  const focus = { focused: 0, focus() { this.focused += 1; } };
  const drawn = /** @type {any} */ (panelOf({}, { focus_handle: () => focus }).render(THEME));
  assert.equal(last(drawn, "track_focus"), focus);
  fire(drawn, "on_mouse_down:left", {}, context);
  assert.equal(focus.focused, 1);
  assert.equal(last(styled(drawn, "focus"), "border_color"), THEME.accent);
  const unfocusable = /** @type {any} */ (panelOf({}, null).render(THEME));
  assert.equal(last(unfocusable, "track_focus"), undefined);
});

test("R reloads at once, even when the merges are fresh, and the button shows the reload", async () => {
  storeRead([githubDeploy()]);
  const panel = panelOf();
  fire(panel.render(THEME), "on_key_down", press("r"), context);
  assert.equal(context.stopped, 1);
  assert.equal(panel.reloading.phase, Phase.BUSY);
  await context.settle();
  assert.equal(asked(recorded, Question.MERGES), 1);
  context.wait(RELOAD_MIN_MS);
  assert.equal(panel.reloading.phase, Phase.DONE);
});

test("an R that lists no modifiers reloads, as a plain R", () => {
  const panel = panelOf();
  fire(panel.render(THEME), "on_key_down", { key: "r", keystroke: "r" }, context);
  assert.equal(panel.reloading.phase, Phase.BUSY);
});

test("R with a modifier, or another key, does nothing", () => {
  const panel = panelOf();
  const drawn = panel.render(THEME);
  for (const modifier of ["control", "alt", "platform", "shift"]) {
    fire(drawn, "on_key_down", press("r", { [modifier]: true }), context);
  }
  fire(drawn, "on_key_down", press("x"), context);
  assert.deepEqual([context.stopped, panel.reloading.phase], [0, Phase.IDLE]);
});

test("a click on the header's reload button reloads, and a read that fails ends on a warning", async () => {
  stub.exec = shell({ [Question.MERGES]: failed("HTTP 502") });
  const panel = panelOf();
  fire(byId(panel.render(THEME), ElementId.RELOAD), "on_click", {}, context);
  await context.settle();
  context.wait(RELOAD_MIN_MS);
  assert.equal(data()?.error, "HTTP 502");
  assert.equal(panel.reloading.phase, Phase.FAILED);
});

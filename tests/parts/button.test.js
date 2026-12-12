import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, shared, stub } from "herdr";
import { Palette, Size } from "../../mods/deploys/config.js";
import { DeployButton } from "../../mods/deploys/parts/button.js";
import { ElementId } from "../../mods/deploys/parts/ids.js";
import { clock, fakeContext } from "../fixtures/context.js";
import { NOW, PRODUCTION, ago, check, githubDeploy, gitlabDeploy } from "../fixtures/merges.js";
import { Run } from "../../mods/deploys/lib/model.js";
import { StoreKey, layoutWith, storeRead } from "../fixtures/store.js";
import { LIGHT_THEME, THEME } from "../fixtures/theme.js";
import { byId, calls, elements, fire, last, styled, texts, tipOf } from "../fixtures/tree.js";

const RESIZE = "layout.resize";

/** @type {any} */
let context;
beforeEach(() => {
  reset();
  clock.start(NOW);
  context = fakeContext();
});
afterEach(() => clock.stop());

/**
 * The top-bar button with these props, and a function that draws it
 * @param {Record<string, unknown>} [props]
 */
function buttonOf(props = {}) {
  stub.props = () => props;
  const button = new DeployButton();
  /** @param {Theme} [theme] */
  const draw = (theme = THEME) => /** @type {any} */ (button.render(theme));
  return { button, draw, control: (/** @type {Theme} */ theme = THEME) => byId(draw(theme), ElementId.BUTTON) };
}

/** Whether a drawn button's rocket glows, as it does while a deploy runs @param {any} drawn */
const glows = (drawn) => elements(drawn).some((element) => calls(element, "loop").length > 0);

/** The resizes the button asked of its block */
const resizes = () => recorded.ran.filter(([command]) => command === RESIZE).map(([, resize]) => resize);

test("the button counts the deploys in the window, in lime whatever the pipelines do", () => {
  storeRead([githubDeploy(), gitlabDeploy(), githubDeploy({ url: "https://github.com/example/storefront/pull/90",
    mergedAt: ago(90) })]);
  const { control } = buttonOf();
  assert.ok(texts(control()).includes("2"));
  const count = elements(control()).find((element) => element.$children.includes("2"));
  assert.equal(last(count, "text_color"), Palette.COUNT.dark);
  const light = elements(control(LIGHT_THEME)).find((element) => element.$children.includes("2"));
  assert.equal(last(light, "text_color"), Palette.COUNT.light);
});

test("with nothing in the window, or nothing read yet, the button shows only its rocket", () => {
  const { control } = buttonOf();
  assert.deepEqual(texts(control()), []);
  storeRead([]);
  assert.deepEqual(texts(control()), []);
});

test("the tooltip names each deploy, or the error of the last read", () => {
  storeRead([githubDeploy({ environment: PRODUCTION.name, base: "main" }), gitlabDeploy()]);
  const { button, draw } = buttonOf();
  assert.deepEqual(tipOf(button.hints, draw, ElementId.BUTTON),
    ["2 deploys in the last hour: storefront to production, rewards to staging"]);
  storeRead([githubDeploy()], { error: "HTTP 502" });
  assert.deepEqual(tipOf(button.hints, draw, ElementId.BUTTON), ["Deploys: HTTP 502"]);
});

test("the rocket glows while a pipeline runs or a merge's is about to start, and rests otherwise", () => {
  const { draw } = buttonOf();
  storeRead([githubDeploy()]);
  assert.equal(glows(draw()), false);
  storeRead([githubDeploy({ checks: [check({ run: Run.RUNNING })] })]);
  assert.equal(glows(draw()), true);
  storeRead([githubDeploy({ checks: [], mergedAt: ago(1) })]);
  assert.equal(glows(draw()), true);
});

test("the button stands out while the panel shows", () => {
  const { control } = buttonOf();
  assert.deepEqual([last(control(), "bg"), last(control(), "text_color")], [THEME.chrome, THEME.muted]);
  assert.equal(last(styled(control(), "hover"), "bg"), THEME.hover);
  stub.layout = () => layoutWith({}, { shown: true });
  assert.deepEqual([last(control(), "bg"), last(control(), "text_color")], [THEME.selected, THEME.foreground]);
});

test("a set width centers the rocket and count with no side padding", () => {
  assert.deepEqual([last(buttonOf().control(), "px"), last(buttonOf().control(), "w")], [Size.BAR_PADDING, undefined]);
  const wide = buttonOf({ width: 64 }).control();
  assert.deepEqual([last(wide, "px"), last(wide, "w"), calls(wide, "justify_center").length], [0, 64, 1]);
});

test("a click shows the panel, or hides it, and the press stays off the bar that drags the window", () => {
  const control = buttonOf().control();
  fire(control, "on_mouse_down:left", {}, context);
  fire(control, "on_click", {}, context);
  stub.layout = () => layoutWith({}, { shown: true });
  fire(control, "on_click", {}, context);
  assert.equal(context.stopped, 1);
  assert.deepEqual(recorded.ran.map(([command]) => command), ["layout.select", "layout.show", "layout.hide"]);
});

test("the button's block takes the button's width, in the window's pixels before zoom, and once per width", () => {
  stub.settings = () => ({ zoom: 1.25 });
  const control = buttonOf().control();
  fire(control, "on_size_change", { width: 50 });
  fire(control, "on_size_change", { width: 50 });
  stub.settings = () => ({ zoom: 0 });
  const named = buttonOf({ block: "top-deploys" }).control();
  fire(named, "on_size_change", { width: 50 });
  assert.deepEqual(resizes(), [{ id: "deploys-button", px: 40 }, { id: "top-deploys", px: 50 }]);
});

test("the button adds the panel to the side panels, and hands the popups its settings without its own props", () => {
  const { button } = buttonOf({ part: undefined, block: "top-deploys", window_minutes: 30, owners: ["example"] });
  assert.deepEqual(shared(StoreKey.PANELS), ["files", "changes", "deploys"]);
  assert.deepEqual(button.rawSettings(), { window_minutes: 30, owners: ["example"] });
  stub.props = () => null;
  assert.deepEqual(button.rawSettings(), {});
});

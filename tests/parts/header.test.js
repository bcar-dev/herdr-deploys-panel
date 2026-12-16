import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { reset } from "herdr";
import { Icon, Palette, icon } from "../../mods/deploys/config.js";
import { Header, RELOAD_CAP } from "../../mods/deploys/parts/header.js";
import { Hints } from "../../mods/deploys/parts/hints.js";
import { ElementId } from "../../mods/deploys/parts/ids.js";
import { WindowOptions } from "../../mods/deploys/parts/options.js";
import { Reloading } from "../../mods/deploys/parts/reload.js";
import { clock, fakeContext } from "../fixtures/context.js";
import { NOW, githubDeploy } from "../fixtures/merges.js";
import { storeRead } from "../fixtures/store.js";
import { LIGHT_THEME, THEME } from "../fixtures/theme.js";
import { byId, fire, ids, last, texts, tipOf } from "../fixtures/tree.js";

/** @type {any} */
let context;
beforeEach(() => {
  reset();
  clock.start(NOW);
  context = fakeContext();
});
afterEach(() => clock.stop());

/** A header whose reloads are counted, drawn as the panel draws it */
function headerOf() {
  const hints = new Hints();
  /** @type {any[]} */
  const reloads = [];
  const header = new Header(hints, new Reloading(), (later) => reloads.push(later),
    new WindowOptions(hints, () => 60, () => {}));
  /** @param {Theme} [theme] */
  const draw = (theme = THEME) => {
    hints.begin();
    const drawn = /** @type {any} */ (header.render(theme, 60));
    hints.end();
    return drawn;
  };
  return { header, hints, reloads, draw };
}

test("the header names the mod beside its rocket and has a display options button, then a reload button", () => {
  const drawn = headerOf().draw();
  assert.deepEqual(texts(drawn), ["Deploys"]);
  assert.deepEqual(drawn.$children[0].$children[0].$args, [icon(Icon.ROCKET)]);
  assert.deepEqual(ids(drawn).filter((id) => !id.endsWith("-hint")), [ElementId.OPTIONS, ElementId.RELOAD]);
});

test("a warning shows when the last read failed while the merges read before still show", () => {
  storeRead([githubDeploy()], { error: "HTTP 502" });
  const { hints, draw } = headerOf();
  const mark = byId(draw(), ElementId.ERROR);
  assert.deepEqual(mark.$children[0].$args, [icon(Icon.TRIANGLE_ALERT)]);
  assert.equal(last(mark.$children[0], "text_color"), Palette.WARNING.dark);
  assert.equal(last(byId(draw(LIGHT_THEME), ElementId.ERROR).$children[0], "text_color"), Palette.WARNING.light);
  assert.deepEqual(tipOf(hints, draw, ElementId.ERROR), ["Last read failed: HTTP 502"]);
});

test("no warning shows after a good read, or when the list itself shows the error", () => {
  storeRead([githubDeploy()]);
  assert.ok(!ids(headerOf().draw()).includes(ElementId.ERROR));
  storeRead([], { error: "HTTP 502" });
  assert.ok(!ids(headerOf().draw()).includes(ElementId.ERROR));
});

test("a click on the reload button reloads, and its press hides its tooltip and stays off the bar", () => {
  const { hints, reloads, draw } = headerOf();
  const reload = byId(draw(), ElementId.RELOAD);
  fire(reload, "on_hover", true, context);
  hints.shown = ElementId.RELOAD;
  fire(reload, "on_mouse_down:left", {}, context);
  assert.equal(hints.shown, null);
  assert.equal(context.stopped, 1);
  fire(reload, "on_click", {}, context);
  assert.deepEqual(reloads, [context]);
});

test("the reload button's arrows brighten under the pointer, drawing again only when that changes", () => {
  const { header, draw } = headerOf();
  const reload = byId(draw(), ElementId.RELOAD);
  fire(reload, "on_hover", true, context);
  fire(reload, "on_hover", true, context);
  assert.deepEqual([header.reloadHovered, context.notified], [true, 1]);
  assert.equal(last(byId(draw(), ElementId.RELOAD).$children.at(-2), "text_color"), THEME.foreground);
  fire(reload, "on_hover", false, context);
  assert.deepEqual([header.reloadHovered, context.notified], [false, 2]);
});

test("the reload button's tooltip names the key that reloads", () => {
  const { hints, draw } = headerOf();
  assert.deepEqual(tipOf(hints, draw, ElementId.RELOAD), ["Reload", RELOAD_CAP]);
});

import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset } from "herdr";
import { Icon, icon } from "../../mods/deploys/config.js";
import { fill } from "../../mods/deploys/lib/format.js";
import { ElementId } from "../../mods/deploys/parts/ids.js";
import { DeployMenu, MenuKey } from "../../mods/deploys/parts/menu.js";
import { fixesAfter } from "../../mods/deploys/store.js";
import { clock, fakeContext } from "../fixtures/context.js";
import { MERGE_URL, NOW, PIPELINE_URL, PULL_URL, RUN_URL, gitlabDeploy } from "../fixtures/merges.js";
import { THEME } from "../fixtures/theme.js";
import { byId, fire, handles, last, styled, texts } from "../fixtures/tree.js";

const LOGS = "https://app.datadoghq.com/logs/livetail?query=env%3Astaging";

/** @type {any} */
let context;
beforeEach(() => {
  reset();
  clock.start(NOW);
  context = fakeContext();
  /** @type {string[]} */
  context.copied = [];
  context.write_to_clipboard = (/** @type {string} */ text) => context.copied.push(text);
});
afterEach(() => clock.stop());

/**
 * A menu's item, by its key
 * @param {any} menu
 * @param {string} key one of MenuKey
 */
const itemOf = (menu, key) => byId(menu, fill(ElementId.MENU_ITEM, { item: key }));

/** A pull request's menu, in the popup of the list it was opened from */
function pullMenu() {
  return new DeployMenu({ overlay: "menu-1", list: "list-1", logs: LOGS, pull: PULL_URL, run: RUN_URL, site: "github" })
    .render(THEME);
}

test("a menu opens the live logs, the pull request and the pipeline run, and copies the live logs' link", () => {
  assert.deepEqual(texts(pullMenu()),
    ["Open live logs", "Open pull request", "Open pipeline run", "Copy live logs link"]);
  assert.deepEqual(itemOf(pullMenu(), MenuKey.LOGS).$children[0].$args, [icon(Icon.SCROLL_TEXT)]);
});

test("each item opens its page, then closes the menu and the list's popup", () => {
  for (const key of [MenuKey.LOGS, MenuKey.PULL, MenuKey.RUN]) fire(itemOf(pullMenu(), key), "on_click", {}, context);
  assert.deepEqual(recorded.executed.map(([, [url]]) => url), [LOGS, PULL_URL, RUN_URL]);
  assert.deepEqual(recorded.closed, ["menu-1", "list-1", "menu-1", "list-1", "menu-1", "list-1"]);
  assert.equal(last(styled(itemOf(pullMenu(), MenuKey.PULL), "hover"), "bg"), THEME.hover);
});

test("copying the link puts it on the clipboard and says so for a moment", () => {
  fire(itemOf(pullMenu(), MenuKey.COPY), "on_click", {}, context);
  assert.deepEqual(context.copied, [LOGS]);
  assert.deepEqual(recorded.notified, [{ title: "Copied the live logs link", timeout: 1500 }]);
  fire(itemOf(new DeployMenu({}).render(THEME), MenuKey.COPY), "on_click", {}, context);
  assert.deepEqual(context.copied, [LOGS, ""], "a menu with no logs copies nothing");
  assert.deepEqual(recorded.closed, ["menu-1", "list-1"], "a menu Herdr did not open as a popup closes nothing");
});

test("a merge request's menu names it so, and a merge with no run says so in a dimmed item that does nothing", () => {
  const menu = new DeployMenu({ logs: LOGS, pull: MERGE_URL, run: null, site: "gitlab" }).render(THEME);
  assert.deepEqual(texts(menu), ["Open live logs", "Open merge request", "No pipeline run", "Copy live logs link"]);
  const run = itemOf(menu, MenuKey.RUN);
  assert.equal(handles(run, "on_click"), false);
  assert.deepEqual([last(run, "text_color"), last(run.$children[0], "text_color")], [THEME.dim, THEME.dim]);
  const logs = itemOf(menu, MenuKey.LOGS);
  assert.deepEqual([last(logs, "text_color"), last(logs.$children[0], "text_color")], [THEME.foreground, THEME.muted]);
});

test("a failed pipeline's menu offers an agent first, which the button is asked to start", () => {
  const menu = new DeployMenu({ overlay: "menu-1", list: "list-1", logs: LOGS, pull: MERGE_URL, run: PIPELINE_URL,
    site: "gitlab", fix: gitlabDeploy() }).render(THEME);
  assert.equal(texts(menu)[0], "Fix with an agent");
  fire(itemOf(menu, MenuKey.FIX), "on_click", {}, context);
  assert.deepEqual(fixesAfter(0).map((request) => request.deploy), [gitlabDeploy()]);
  assert.deepEqual(recorded.closed, ["menu-1", "list-1"]);
  assert.deepEqual([recorded.notified, recorded.executed], [[], []]);
});

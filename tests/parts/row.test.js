import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, setShared } from "herdr";
import { Icon, icon } from "../../mods/deploys/config.js";
import { datadogUrl } from "../../mods/deploys/lib/links.js";
import { Run, Work } from "../../mods/deploys/lib/model.js";
import { readSettings } from "../../mods/deploys/lib/settings.js";
import { Hints } from "../../mods/deploys/parts/hints.js";
import { ElementId } from "../../mods/deploys/parts/ids.js";
import { DeployRows } from "../../mods/deploys/parts/row.js";
import { fill } from "../../mods/deploys/lib/format.js";
import { fixesAfter, setWork } from "../../mods/deploys/store.js";
import { clock, fakeContext } from "../fixtures/context.js";
import {
  MERGE_URL, MINUTE, NOW, PIPELINE_URL, PULL_URL, RUN_URL, WORKFLOW, check, githubDeploy, gitlabDeploy,
} from "../fixtures/merges.js";
import { StoreKey } from "../fixtures/store.js";
import { THEME } from "../fixtures/theme.js";
import { byId, calls, elements, fire, handles, last, styled, texts, tipOf } from "../fixtures/tree.js";

const COLOR = "#fb923c";
const SETTINGS = readSettings({ datadog: { services: { rewards: "rewards-api-*" } } });
/** The menu's popup, by its rows: four, and a fifth to start an agent */
const MENU = Object.freeze({ mod: "deploys", kind: "popup", width: 230 });

/** @type {any} */
let context;
beforeEach(() => {
  reset();
  clock.start(NOW);
  context = fakeContext();
});
afterEach(() => clock.stop());

/**
 * The rows of a list in a popup, with the number of times they closed it
 * @param {DeploySettings} [settings]
 */
function rowsOf(settings = SETTINGS) {
  const hints = new Hints();
  const closed = { count: 0 };
  const rows = new DeployRows(settings, hints, "list-1", () => { closed.count += 1; });
  /** @param {Deploy} deploy */
  const draw = (deploy) => {
    hints.begin();
    const row = rows.row(THEME, deploy, COLOR, NOW);
    hints.end();
    return /** @type {any} */ (row);
  };
  return { hints, closed, draw };
}

/** @param {Deploy} deploy */
const rowId = (deploy) => fill(ElementId.ROW, { url: deploy.url });
/** @param {Deploy} deploy */
const runId = (deploy) => fill(ElementId.RUN, { url: deploy.url });

test("a row shows the service, its environment, its pipeline and its age, then its merge", () => {
  const { draw } = rowsOf();
  const row = draw(githubDeploy());
  assert.deepEqual(texts(row), ["storefront", "staging", "Deployed", "10m", "#118", "Retry the payment webhooks"]);
  assert.deepEqual(byId(row, runId(githubDeploy())).$children[0].$args, [icon(Icon.PASSED)]);
  assert.equal(last(styled(row, "hover"), "bg"), THEME.hover);
});

test("production is a filled dot and a filled chip, and the other environments are ringed", () => {
  const { draw } = rowsOf();
  /** @param {Deploy} deploy */
  const marks = (deploy) => {
    const all = elements(draw(deploy));
    const chip = all.find((element) => element.$children.includes(deploy.environment));
    const dot = all.find((element) => calls(element, "rounded_full").length > 0);
    return { chip: [last(chip, "bg"), last(chip, "border_color")], dot: [last(dot, "bg"), last(dot, "border_color")] };
  };
  assert.deepEqual(marks(githubDeploy({ environment: "production", base: "main" })),
    { chip: [THEME.selected, undefined], dot: [COLOR, undefined] });
  assert.deepEqual(marks(githubDeploy()), { chip: [undefined, THEME.border], dot: [undefined, COLOR] });
});

test("a running pipeline says how long it has left, from the lengths learned on its branch", () => {
  setShared(StoreKey.DURATIONS, { [`${WORKFLOW}@dev`]: { ms: 8 * MINUTE, at: NOW } });
  const { draw } = rowsOf();
  assert.ok(texts(draw(githubDeploy({ checks: [check({ run: Run.RUNNING })] }))).includes("3m left"));
});

test("a click on a row opens the service's live logs and closes the popup", () => {
  const { closed, draw } = rowsOf();
  fire(draw(gitlabDeploy()), "on_click", {}, context);
  assert.deepEqual(recorded.executed.map(([command, args]) => [command, ...args]),
    [["open", datadogUrl("app.datadoghq.com", "staging", "rewards-api-*", NOW)]]);
  assert.equal(closed.count, 1);
});

test("a right click opens the deploy's menu, with its pipeline's page, and keeps the press from the list", () => {
  const { draw } = rowsOf();
  fire(draw(githubDeploy()), "on_mouse_down:right", {}, context);
  assert.equal(context.stopped, 1);
  assert.deepEqual(recorded.opened, [{ ...MENU, height: 130, props: { part: "menu", list: "list-1",
    logs: datadogUrl("app.datadoghq.com", "staging", "storefront-*", NOW), pull: PULL_URL, run: RUN_URL, fix: null,
    deploy: null, site: "github" } }]);
});

test("a merge whose deploy job has not run says Merged in blue, and its menu offers the job in a fifth row", () => {
  const { draw } = rowsOf();
  const merged = gitlabDeploy({ checks: [check({ url: PIPELINE_URL })],
    job: { id: "gid://gitlab/Ci::Build/5", run: Run.MERGED, playable: true } });
  const row = draw(merged);
  const run = byId(row, runId(merged));
  assert.deepEqual(texts(run), ["Merged"]);
  assert.deepEqual([run.$children[0].$args, last(run, "text_color")], [[icon(Icon.GIT_MERGE)], "#428fdc"]);
  fire(row, "on_mouse_down:right", {}, context);
  const [menu] = recorded.opened;
  assert.deepEqual([menu.height, menu.props.deploy, menu.props.fix], [160, merged, null]);
});

test("a failed pipeline's menu offers an agent in a fifth row", () => {
  const { draw } = rowsOf();
  fire(draw(gitlabDeploy()), "on_mouse_down:right", {}, context);
  const [menu] = recorded.opened;
  assert.deepEqual([menu.height, menu.props.fix, menu.props.run, menu.props.site], [160, gitlabDeploy(), PIPELINE_URL,
    "gitlab"]);
});

test("a click on a failed pipeline asks for an agent, closes the popup, and does not open the live logs", () => {
  const { closed, draw } = rowsOf();
  const run = byId(draw(gitlabDeploy()), runId(gitlabDeploy()));
  assert.deepEqual(texts(run), ["Failed"]);
  fire(run, "on_mouse_down:left", {}, context);
  fire(run, "on_click", {}, context);
  assert.equal(context.stopped, 2);
  assert.deepEqual(fixesAfter(0).map((request) => request.deploy.url), [MERGE_URL]);
  assert.equal(closed.count, 1);
  assert.deepEqual(recorded.executed, []);
  assert.equal(last(styled(run, "hover"), "bg"), THEME.selected);
});

test("a pipeline that did not fail takes no click of its own", () => {
  const { draw } = rowsOf();
  const deploy = githubDeploy({ checks: [check({ run: Run.RUNNING })] });
  assert.equal(handles(byId(draw(deploy), runId(deploy)), "on_click"), false);
});

test("while its agent starts, a failed row says so, takes no click, and its menu offers no agent", () => {
  setWork(MERGE_URL, Work.STARTING);
  const { draw } = rowsOf();
  const row = draw(gitlabDeploy());
  const run = byId(row, runId(gitlabDeploy()));
  assert.deepEqual(texts(run), ["Starting an agent"]);
  assert.equal(handles(run, "on_click"), false);
  fire(row, "on_mouse_down:right", {}, context);
  assert.deepEqual([recorded.opened[0].height, recorded.opened[0].props.fix], [130, null]);
});

test("a row's tooltip names the live logs' filter, and a failed one's how to fix its pipeline", () => {
  const { hints, draw } = rowsOf();
  assert.deepEqual(tipOf(hints, () => draw(githubDeploy()), rowId(githubDeploy())),
    ["Live logs: env:staging service:storefront-*"]);
  assert.deepEqual(tipOf(hints, () => draw(gitlabDeploy()), rowId(gitlabDeploy())),
    ["Live logs: env:staging service:rewards-api-*", "Click Failed to start an agent that fixes the pipeline"]);
});

test("a right click hides the row's tooltip", () => {
  const { hints, draw } = rowsOf();
  const row = draw(githubDeploy());
  fire(row, "on_hover", true, context);
  hints.shown = rowId(githubDeploy());
  fire(row, "on_mouse_down:right", {}, context);
  assert.equal(hints.shown, null);
});

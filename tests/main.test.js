import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, setShared, stub } from "herdr";
import { TICK_MS } from "../mods/deploys/config.js";
import Deploys from "../mods/deploys/main.js";
import { DeployButton } from "../mods/deploys/parts/button.js";
import { ElementId } from "../mods/deploys/parts/ids.js";
import { DeployList } from "../mods/deploys/parts/list.js";
import { DeployMenu } from "../mods/deploys/parts/menu.js";
import { DeployPanel } from "../mods/deploys/parts/panel.js";
import { Run } from "../mods/deploys/lib/model.js";
import { askDeploy, askFix } from "../mods/deploys/store.js";
import { fakeContext } from "./fixtures/context.js";
import { PULL_URL, githubDeploy, gitlabDeploy } from "./fixtures/merges.js";
import { Question, asked, json, ok, shell } from "./fixtures/shell.js";
import { StoreKey, layoutWith } from "./fixtures/store.js";
import { THEME } from "./fixtures/theme.js";
import { byId, texts } from "./fixtures/tree.js";

/** The commands of a loop that Herdr ends, as it does once a newer build of the mod runs */
const ENDED = new Error("a newer build runs");

beforeEach(() => {
  reset();
  stub.theme = () => THEME;
  stub.nextCommand = () => new Promise(() => {});
});

/**
 * A view of the mod, started as Herdr starts it, with the block's props
 * @param {Record<string, unknown> | null} props
 * @param {{ checking?: boolean }} [options]
 */
function start(props, { checking = false } = {}) {
  stub.props = () => props;
  stub.checking = () => checking;
  const view = new Deploys();
  const context = fakeContext();
  view.init(null, context);
  return { view, context };
}

/**
 * The part a block draws, under herdr-app check
 * @param {Record<string, unknown> | null} props
 */
const partOf = (props) => start(props, { checking: true }).view.part;

test("a block draws the part its props name, and the top-bar button when they name none", () => {
  assert.ok(partOf({ part: "list" }) instanceof DeployList);
  assert.ok(partOf({ part: "panel" }) instanceof DeployPanel);
  assert.ok(partOf({ part: "menu", logs: "https://example.com" }) instanceof DeployMenu);
  assert.ok(partOf({}) instanceof DeployButton);
  assert.ok(partOf(null) instanceof DeployButton);
  const { view, context } = start({}, { checking: true });
  assert.equal(byId(view.render(context), ElementId.BUTTON).$id, ElementId.BUTTON);
});

test("the list opened from the palette, and the panel, take the top-bar button's settings", () => {
  stub.layout = () => ({ id: "root", children: [
    { id: "side", content: { mod: "deploys", props: { part: "panel", window_minutes: 5 } } },
    layoutWith({ window_minutes: 30, block: "deploys-top" }),
  ] });
  const popup = start({ overlay: "palette-1" }, { checking: true });
  assert.ok(popup.view.part instanceof DeployList);
  assert.ok(texts(popup.view.render(popup.context)).includes("Nothing deployed in the last 30 minutes"));
  const panel = start({ part: "panel" }, { checking: true });
  assert.ok(texts(panel.view.render(panel.context)).includes("Nothing deployed in the last 30 minutes"));
  stub.layout = () => ({ id: "root", children: [] });
  const alone = start({ overlay: "palette-2" }, { checking: true });
  assert.ok(texts(alone.view.render(alone.context)).includes("Nothing deployed in the last hour"),
    "without a button, the defaults");
});

test("the window chosen on the panel's slider takes the place of the button's, for its reads and every list", () => {
  stub.layout = () => ({ id: "root", children: [layoutWith({ window_minutes: 30, block: "deploys-top" })] });
  setShared(StoreKey.WINDOW, 1440);
  const popup = start({ overlay: "palette-1" }, { checking: true });
  assert.ok(texts(popup.view.render(popup.context)).includes("Nothing deployed in the last day"));
  const panel = start({ part: "panel" }, { checking: true });
  assert.ok(texts(panel.view.render(panel.context)).includes("Nothing deployed in the last day"));
  const button = /** @type {DeployButton} */ (partOf({ window_minutes: 30, owners: ["example"] }));
  assert.deepEqual(button.rawSettings(), { window_minutes: 1440, owners: ["example"] });
});

test("under herdr-app check, and in any block but the button, the view starts no work", () => {
  for (const [props, checking] of [[{}, true], [{ part: "panel" }, false], [{ overlay: "palette-1" }, false]]) {
    const { view, context } = start(/** @type {Record<string, unknown>} */ (props), { checking: Boolean(checking) });
    askFix(githubDeploy());
    view.render(context);
    assert.deepEqual([context.spawned, context.repeats, view.fixServedAt], [[], [], null]);
  }
});

test("the button reads the merges at once, then on every tick", async () => {
  const { context } = start({ owners: ["example"], gitlab: false });
  assert.equal(context.spawned.length, 2, "the read, and the loop that answers the mod's commands");
  assert.deepEqual(context.repeats.map((/** @type {{ ms: number }} */ repeat) => repeat.ms), [TICK_MS]);
  await context.spawned[0];
  assert.equal(asked(recorded, Question.MERGES), 1);
  const ticked = fakeContext();
  setShared(StoreKey.DATA, null);
  context.repeats[0].run(ticked);
  await ticked.settle();
  assert.equal(asked(recorded, Question.MERGES), 2);
});

test("the button answers the toggle command by showing or hiding the panel, and draws after each command", async () => {
  const commands = ["toggle", "reload"];
  stub.nextCommand = async () => {
    if (!commands.length) throw ENDED;
    return /** @type {string} */ (commands.shift());
  };
  const { context } = start({});
  await assert.rejects(context.spawned[1], ENDED);
  assert.deepEqual(recorded.ran.filter(([command]) => command.startsWith("layout.")).map(([command]) => command),
    ["layout.select", "layout.show"]);
  assert.equal(context.notified, 2);
});

test("the button starts the agents asked for since it started, once each, not those taken elsewhere", async () => {
  askFix(githubDeploy({ number: 1 }));
  stub.exec = shell({ "gh repo clone": ok(), git: ok() });
  const { view, context } = start({ agent: ["claude"], gitlab: false });
  await context.spawned[0];
  askFix(githubDeploy());
  view.render(context);
  view.render(context);
  await context.spawned[2];
  assert.equal(context.spawned.length, 3, "one agent, not one per drawing");
  const agents = recorded.ran.filter(([command]) => command === "space.new");
  assert.deepEqual(agents.map(([, space]) => [space.name, space.argv]), [["storefront#118", ["claude"]]]);
  askFix(githubDeploy({ url: `${PULL_URL}0`, number: 1180 }));
  setShared(StoreKey.FIX_SERVED, Date.now() + 60_000);
  view.render(context);
  await context.spawned[3];
  assert.equal(recorded.ran.filter(([command]) => command === "space.new").length, 1, "another button took it");
});

test("the button plays the deploy jobs asked for", async () => {
  stub.exec = shell({ [Question.PLAY]: json({ data: { jobPlay: { errors: [] } } }) });
  const { view, context } = start({ gitlab: false });
  await context.spawned[0];
  askDeploy(gitlabDeploy({ job: { id: "gid://gitlab/Ci::Build/5", run: Run.MERGED, playable: true } }));
  view.render(context);
  await context.spawned[2];
  assert.equal(asked(recorded, Question.PLAY), 1);
  assert.equal(recorded.ran.filter(([command]) => command === "space.new").length, 0, "and starts no agent");
});

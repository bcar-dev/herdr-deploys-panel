import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, setShared } from "herdr";
import { fill } from "../../mods/deploys/lib/format.js";
import { Hints } from "../../mods/deploys/parts/hints.js";
import { ElementId } from "../../mods/deploys/parts/ids.js";
import { DeployList } from "../../mods/deploys/parts/list.js";
import { clock, fakeContext } from "../fixtures/context.js";
import { NOW, ago, githubDeploy, gitlabDeploy } from "../fixtures/merges.js";
import { samples } from "../fixtures/samples.js";
import { StoreKey, storeRead } from "../fixtures/store.js";
import { THEME } from "../fixtures/theme.js";
import { byId, elements, fire, handles, ids, last, texts } from "../fixtures/tree.js";

beforeEach(() => {
  reset();
  clock.start(NOW);
});
afterEach(() => clock.stop());

/**
 * The ids of the rows a list draws, in order
 * @param {any} drawn
 * @param {Deploy[]} deploys
 */
function rowIds(drawn, deploys) {
  const wanted = new Set(deploys.map((deploy) => fill(ElementId.ROW, { url: deploy.url })));
  return ids(drawn).filter((id) => wanted.has(id));
}

/**
 * Stores the made-up deploys, with the lengths learned for their pipelines
 * @return {Deploy[]}
 */
function storeSamples() {
  const { deploys, durations } = samples(NOW);
  const learned = Object.entries(durations).map(([key, ms]) => [key, { ms, at: NOW }]);
  setShared(StoreKey.DURATIONS, Object.fromEntries(learned));
  storeRead(deploys);
  return deploys;
}

test("the popup lists a row for each deploy in the window, newest first, under its heading", () => {
  const deploys = storeSamples();
  const drawn = /** @type {any} */ (new DeployList({ settings: {}, overlay: "palette-1" }).render(THEME));
  assert.deepEqual(rowIds(drawn, deploys), deploys.map((deploy) => fill(ElementId.ROW, { url: deploy.url })));
  assert.deepEqual(texts(drawn).slice(0, 2), ["Deployed in the last hour", "Click a row for its live logs"]);
  assert.equal(last(drawn, "bg"), THEME.popover);
  assert.ok(texts(drawn).includes("4m left"), "the release knows how long its deploy takes");
});

test("only a failed pipeline takes a click of its own", () => {
  const deploys = storeSamples();
  const drawn = new DeployList({ settings: {} }).render(THEME);
  const clickable = deploys.filter((deploy) => handles(byId(drawn, fill(ElementId.RUN, { url: deploy.url })),
    "on_click"));
  assert.deepEqual(clickable.map((deploy) => deploy.repo), ["rewards"]);
});

test("a deploy merged before the window is left out, and the window comes from the settings", () => {
  const old = githubDeploy({ mergedAt: ago(45), url: "https://github.com/example/storefront/pull/100" });
  storeRead([gitlabDeploy(), old]);
  assert.deepEqual(rowIds(new DeployList({ settings: { window_minutes: 30 } }).render(THEME), [gitlabDeploy(), old]),
    [fill(ElementId.ROW, { url: gitlabDeploy().url })]);
});

test("each service keeps its own color, shared by its rows", () => {
  const second = githubDeploy({ url: "https://github.com/example/storefront/pull/119", mergedAt: ago(20) });
  storeRead([githubDeploy(), second, gitlabDeploy()]);
  const drawn = new DeployList({ settings: {} }).render(THEME);
  const colors = elements(drawn).filter((element) => element.$calls.some((/** @type {[string]} */ [name]) =>
    name === "rounded_full")).map((dot) => last(dot, "border_color"));
  assert.equal(colors.length, 3);
  assert.equal(colors[0], colors[2], "both storefront rows");
  assert.notEqual(colors[0], colors[1]);
});

test("the side panel's list has a section heading with the count, and no popup background", () => {
  storeRead([githubDeploy(), gitlabDeploy()]);
  const drawn = /** @type {any} */ (new DeployList({ settings: {}, embedded: true, hints: new Hints() }).render(THEME));
  assert.deepEqual(texts(drawn).slice(0, 2), ["Deployed in the last hour", "2"]);
  assert.ok(!texts(drawn).includes("Click a row for its live logs"));
  assert.equal(last(drawn, "bg"), undefined);
});

test("with nothing in the window the list names the branches that count, and the error when the read failed", () => {
  storeRead([]);
  assert.deepEqual(texts(new DeployList({ settings: {} }).render(THEME)),
    ["Nothing deployed in the last hour", "Your merges into dev and main show here."]);
  storeRead([], { error: "HTTP 502" });
  assert.deepEqual(texts(new DeployList({ settings: {} }).render(THEME)), ["Can't read your deploys", "HTTP 502"]);
  setShared(StoreKey.DATA, null);
  assert.equal(byId(new DeployList({ settings: {} }).render(THEME), ElementId.LIST).$id, ElementId.LIST,
    "before the first read");
});

test("a row's click closes the popup the list is in, and a list in the side panel stays", () => {
  storeRead([githubDeploy()]);
  const rowId = fill(ElementId.ROW, { url: githubDeploy().url });
  for (const listProps of [{ settings: {}, overlay: "palette-1" }, { settings: {}, embedded: true }]) {
    fire(byId(new DeployList(listProps).render(THEME), rowId), "on_click", {}, fakeContext());
  }
  assert.deepEqual(recorded.closed, ["palette-1"]);
});

test("a list with its own tooltips drops the one of a row that is gone, and the side panel's leaves that to it", () => {
  storeRead([githubDeploy()]);
  const rowId = fill(ElementId.ROW, { url: githubDeploy().url });
  const list = new DeployList({ settings: {} });
  list.hints.shown = rowId;
  list.render(THEME);
  assert.equal(list.hints.shown, rowId);
  storeRead([]);
  list.render(THEME);
  assert.equal(list.hints.shown, null);
  const shared = new Hints();
  shared.shown = rowId;
  new DeployList({ settings: {}, embedded: true, hints: shared }).render(THEME);
  assert.equal(shared.shown, rowId);
});

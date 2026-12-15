import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, setShared, shared, stub } from "herdr";
import { FAST_REFRESH_MS, GH_TIMEOUT_MS, REFRESH_MS } from "../mods/deploys/config.js";
import { Ask, Run, Work } from "../mods/deploys/lib/model.js";
import { readSettings } from "../mods/deploys/lib/settings.js";
import {
  askDeploy, askFix, claimFix, data, durationsFor, fixesAfter, isFetching, lastFixAt, refresh, setWork, work,
} from "../mods/deploys/store.js";
import { clock } from "./fixtures/context.js";
import {
  MINUTE, NOW, WORKFLOW, ago, check, checkRunNode, githubDeploy, gitlabDeploy, gitlabMergesAnswer, mergeRequestNode,
  pullNode, searchAnswer,
} from "./fixtures/merges.js";
import { Question, asked, failed, json, shell } from "./fixtures/shell.js";
import { StoreKey, storeRead } from "./fixtures/store.js";

/** The settings of a button that names its accounts and groups, so a read asks only for the merges */
const SETTINGS = readSettings({ owners: ["example"], gitlab: { groups: ["example"] } });
const GITHUB_HINT = "Install the GitHub CLI (gh), then run gh auth login";

beforeEach(() => {
  reset();
  clock.start(NOW);
});
afterEach(() => clock.stop());

/**
 * Scripts gh's and glab's answers to the merges, with one merge on each site unless a test says otherwise
 * @param {Record<string, any>} [answers]
 */
function sites(answers = {}) {
  stub.exec = shell({
    [Question.MERGES]: json(searchAnswer([[pullNode({}, [checkRunNode("COMPLETED", "SUCCESS")])], []])),
    [Question.GITLAB_MERGES]: json(gitlabMergesAnswer([[mergeRequestNode({ mergeCommitSha: null,
      diffHeadSha: null })], []])),
    [Question.PIPELINES]: json({ data: {} }),
    ...answers,
  });
}

/** How many times the merges were asked for on GitHub */
const reads = () => asked(recorded, Question.MERGES);

test("a refresh reads both sites at once, and keeps their merges, your login and when it read them", async () => {
  sites();
  clock.start(NOW + 123);
  await refresh(SETTINGS);
  const read = data();
  assert.deepEqual(read?.deploys.map((deploy) => deploy.url), [githubDeploy().url, gitlabDeploy().url]);
  assert.deepEqual([read?.fetchedAt, read?.login, read?.error], [NOW + 123, "ana", null]);
  assert.match(recorded.executed[0][1][3], /merged:>=2026-12-11T11:00:00Z /, "the window starts without milliseconds");
  assert.equal(shared(StoreKey.FETCHING), 0);
  assert.equal(isFetching(), false);
});

test("a refresh waits while another copy of the mod reads, until that read has stalled", async () => {
  sites();
  setShared(StoreKey.FETCHING, NOW);
  assert.equal(isFetching(), true);
  await refresh(SETTINGS, true);
  assert.equal(reads(), 0);
  clock.advance(3 * GH_TIMEOUT_MS);
  await refresh(SETTINGS, true);
  assert.equal(reads(), 1);
});

test("merges are read again after a minute, or after 15 s while a pipeline or deploy job runs or one is starting",
  async () => {
    sites();
    storeRead([githubDeploy()]);
    clock.advance(REFRESH_MS - 1);
    await refresh(SETTINGS);
    assert.equal(reads(), 0);
    clock.advance(1);
    await refresh(SETTINGS);
    assert.equal(reads(), 1);
    const deploying = githubDeploy({ job: { id: "gid://gitlab/Ci::Build/5", run: Run.RUNNING, playable: false } });
    const starting = githubDeploy({ checks: [], mergedAt: ago(1) });
    for (const deploy of [githubDeploy({ checks: [check({ run: Run.RUNNING })] }), starting, deploying]) {
      storeRead([deploy], { fetchedAt: Date.now() });
      clock.advance(FAST_REFRESH_MS - 1);
      await refresh(SETTINGS);
      clock.advance(1);
      await refresh(SETTINGS);
    }
    assert.equal(reads(), 4);
    storeRead([githubDeploy({ checks: [] })], { fetchedAt: Date.now() });
    clock.advance(FAST_REFRESH_MS);
    await refresh(SETTINGS);
    assert.equal(reads(), 4, "a merge older than 5 minutes with no pipeline has none, and waits for the minute");
  });

test("a reload asked for reads at once, and a hidden window reads nothing until then", async () => {
  sites();
  storeRead([githubDeploy()]);
  await refresh(SETTINGS, true);
  assert.equal(reads(), 1);
  stub.window = () => ({ platform: "darwin", visible: false });
  clock.advance(REFRESH_MS);
  await refresh(SETTINGS);
  assert.equal(reads(), 1);
  await refresh(SETTINGS, true);
  assert.equal(reads(), 2);
  stub.window = () => null;
  clock.advance(REFRESH_MS);
  await refresh(SETTINGS);
  assert.equal(reads(), 3, "a window Herdr does not describe counts as shown");
});

test("a site that fails keeps its last merges and shows its error, and both sites' errors show together", async () => {
  sites();
  await refresh(SETTINGS);
  sites({ [Question.MERGES]: failed("HTTP 502") });
  await refresh(SETTINGS, true);
  assert.deepEqual([data()?.deploys.length, data()?.login, data()?.error], [2, "ana", "HTTP 502"]);
  sites({ [Question.MERGES]: failed("HTTP 502"), [Question.GITLAB_MERGES]: failed("glab: 401 Unauthorized") });
  await refresh(SETTINGS, true);
  assert.equal(data()?.error, "HTTP 502. 401 Unauthorized");
});

test("a site whose tool is missing is left out, and when both are missing GitHub's install hint shows", async () => {
  const absent = new Error("ENOENT");
  sites({ [Question.MERGES]: absent });
  await refresh(SETTINGS);
  assert.deepEqual([data()?.deploys.map((deploy) => deploy.url), data()?.login, data()?.error],
    [[gitlabDeploy().url], null, null]);
  sites({ [Question.MERGES]: absent, [Question.GITLAB_MERGES]: absent });
  await refresh(SETTINGS, true);
  assert.equal(data()?.error, GITHUB_HINT);
  const glab = asked(recorded, "glab");
  await refresh(readSettings({ owners: ["example"], gitlab: false }), true);
  assert.equal(data()?.error, GITHUB_HINT, "GitLab turned off counts as missing");
  assert.equal(asked(recorded, "glab"), glab, "and is not asked");
});

test("a deploy's pipeline lengths are those learned on its branch", () => {
  setShared(StoreKey.DURATIONS, { [`${WORKFLOW}@dev`]: { ms: 6 * MINUTE, at: NOW },
    [`${WORKFLOW}@main`]: { ms: 9 * MINUTE, at: NOW } });
  assert.deepEqual(durationsFor(githubDeploy()), { [WORKFLOW]: 6 * MINUTE });
  assert.deepEqual(durationsFor(githubDeploy({ base: "preview" })), {});
});

test("each agent request is taken once, and a button that starts takes none of the old ones", () => {
  assert.equal(lastFixAt(), 0);
  askFix(gitlabDeploy());
  askFix(githubDeploy());
  const [first, second] = fixesAfter(0);
  assert.deepEqual([first.at, second.at], [NOW, NOW + 1], "a request within the same millisecond still comes later");
  assert.equal(second.deploy.url, githubDeploy().url);
  assert.equal(lastFixAt(), second.at);
  assert.deepEqual(fixesAfter(first.at), [second]);
  assert.equal(claimFix(first.at), true);
  assert.equal(claimFix(first.at), false, "a second button finds it taken");
  assert.equal(shared(StoreKey.FIX_SERVED), first.at);
  askDeploy(gitlabDeploy());
  assert.deepEqual(fixesAfter(0).map((request) => request.action), [Ask.FIX, Ask.FIX, Ask.DEPLOY]);
});

test("the queue keeps the last ten requests", () => {
  for (let nth = 0; nth < 12; nth += 1) askFix(githubDeploy({ number: nth }));
  assert.deepEqual(fixesAfter(0).map((request) => request.deploy.number), [2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
});

test("a merge shows its agent starting until the work is done", () => {
  assert.deepEqual(work(), {});
  setWork(githubDeploy().url, Work.STARTING);
  setWork(gitlabDeploy().url, Work.STARTING);
  assert.deepEqual(work(), { [githubDeploy().url]: Work.STARTING, [gitlabDeploy().url]: Work.STARTING });
  setWork(githubDeploy().url, null);
  assert.deepEqual(work(), { [gitlabDeploy().url]: Work.STARTING });
});

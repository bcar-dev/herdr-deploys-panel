import { afterEach, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, setShared, shared, stub } from "herdr";
import { DURATION_TTL_MS, MERGED_TTL_MS, OWNERS_TTL_MS } from "../mods/deploys/config.js";
import { MissingTool } from "../mods/deploys/cli.js";
import { Run, Site } from "../mods/deploys/lib/model.js";
import { readSettings } from "../mods/deploys/lib/settings.js";
import {
  failedGitlabJobs, learnedLengths, playDeployJob, readGithub, readGitlab, settle,
} from "../mods/deploys/sources.js";
import { clock } from "./fixtures/context.js";
import {
  MERGE_URL, MINUTE, NOW, PIPELINE_ID, PIPELINE_URL, STAGING, ago, check, checkRunNode, githubDeploy, gitlabDeploy,
  gitlabMergesAnswer, mergeRequestNode, pipelinesAnswer, pullNode, searchAnswer, statusNode,
} from "./fixtures/merges.js";
import { Question, asked, failed, json, shell } from "./fixtures/shell.js";
import { StoreKey } from "./fixtures/store.js";

const SINCE = "2026-12-11T11:00:00Z";
const RELEASE_URL = "https://github.com/example/storefront/pull/120";
const OWNERS = { data: { viewer: { login: "ana", organizations: { nodes: [{ login: "example" }] } } } };
/** The last passed runs of the merges' workflow, 6, 8 and 7 minutes long */
const RUNS = { workflow_runs: [6, 8, 7].map((minutes) => ({ run_started_at: ago(minutes + 30),
  updated_at: ago(30) })) };

beforeEach(() => {
  reset();
  clock.start(NOW);
});
afterEach(() => clock.stop());

/**
 * The button's settings, with GitHub's accounts named so no question asks for them unless a test wants it
 * @param {Record<string, unknown>} [props]
 */
function settingsWith(props = {}) {
  return readSettings({ owners: ["example"], ...props });
}

/**
 * A release pull request, from dev into main, assigned to nobody
 * @param {Record<string, unknown>} [overrides]
 */
function releaseNode(overrides = {}) {
  return pullNode({ number: 120, url: RELEASE_URL, baseRefName: "main", headRefName: "dev", assignees: { nodes: [] },
    ...overrides });
}

/**
 * The answer to the commits question, with the first release carrying a commit by this login
 * @param {string} login
 */
function commitsBy(login) {
  return { data: { c0: { pullRequest: { first: { nodes: [{ commit: { authors: { nodes: [{ user: { login } }] } } }] },
    last: { nodes: [] } } } } };
}

test("your merges on GitHub are those assigned to you, searched in the settings' accounts", async () => {
  const theirs = pullNode({ number: 119, url: "https://github.com/example/storefront/pull/119",
    assignees: { nodes: [{ login: "lea" }] } });
  stub.exec = shell({ [Question.MERGES]: json(searchAnswer([[pullNode({}, [checkRunNode("COMPLETED", "SUCCESS")]),
    theirs], []])) });
  const { deploys, login } = await readGithub(settingsWith(), SINCE);
  assert.equal(login, "ana");
  assert.deepEqual(deploys, [githubDeploy()]);
  const query = recorded.executed[0][1][3];
  assert.match(query, /is:pr is:merged base:dev assignee:@me merged:>=2026-12-11T11:00:00Z user:example/);
  assert.match(query, /is:pr is:merged base:main assignee:@me merged:>=2026-12-11T11:00:00Z user:example/);
  assert.match(query, /is:pr is:merged base:main head:dev merged:>=2026-12-11T11:00:00Z user:example/);
});

test("a pull request assigned to you merged straight into main deploys to production, with no commit question",
  async () => {
    const direct = pullNode({ number: 123, url: `${RELEASE_URL}3`, baseRefName: "main", headRefName: "fix-cart" });
    stub.exec = shell({ [Question.MERGES]: json(searchAnswer([[], [direct], []])) });
    const { deploys } = await readGithub(settingsWith(), SINCE);
    assert.deepEqual(deploys.map((deploy) => [deploy.number, deploy.environment, deploy.release]),
      [[123, "production", false]]);
    assert.equal(asked(recorded, Question.COMMITS), 0);
  });

test("without accounts in the settings, your login and your organizations are asked once a day", async () => {
  stub.exec = shell({ [Question.OWNERS]: json(OWNERS), [Question.MERGES]: json(searchAnswer([[], []])) });
  const settings = readSettings({});
  await readGithub(settings, SINCE);
  await readGithub(settings, SINCE);
  assert.equal(asked(recorded, Question.OWNERS), 1);
  assert.match(recorded.executed[1][1][3], /user:ana user:example/);
  clock.advance(OWNERS_TTL_MS);
  await readGithub(settings, SINCE);
  assert.equal(asked(recorded, Question.OWNERS), 2);
});

test("a release is yours when it carries your commit, asked once and kept for two days", async () => {
  const other = releaseNode({ number: 121, url: `${RELEASE_URL}1` });
  stub.exec = shell({ [Question.MERGES]: json(searchAnswer([[], [], [releaseNode(), other]])),
    [Question.COMMITS]: json(commitsBy("Ana")) });
  const first = await readGithub(settingsWith(), SINCE);
  assert.deepEqual(first.deploys.map((deploy) => [deploy.url, deploy.release]), [[RELEASE_URL, true]]);
  await readGithub(settingsWith(), SINCE);
  assert.equal(asked(recorded, Question.COMMITS), 1);
  assert.deepEqual(Object.keys(/** @type {any} */ (shared(StoreKey.MINE))), [RELEASE_URL, `${RELEASE_URL}1`]);
  clock.advance(MERGED_TTL_MS);
  await readGithub(settingsWith(), SINCE);
  assert.equal(asked(recorded, Question.COMMITS), 2);
});

test("a release assigned to you needs no question and shows once, and one whose question failed is asked again",
  async () => {
    const assigned = releaseNode({ number: 122, url: `${RELEASE_URL}2`, assignees: { nodes: [{ login: "ana" }] } });
    stub.exec = shell({ [Question.MERGES]: json(searchAnswer([[], [assigned], [assigned, releaseNode()]])),
      [Question.COMMITS]: failed("HTTP 502") });
    const { deploys } = await readGithub(settingsWith(), SINCE);
    assert.deepEqual(deploys.map((deploy) => deploy.number), [122]);
    assert.deepEqual(shared(StoreKey.MINE), {});
    await readGithub(settingsWith(), SINCE);
    assert.equal(asked(recorded, Question.COMMITS), 2);
    assert.doesNotMatch(recorded.executed[1][1][3], /pullRequest\(number: 122\)/);
  });

test("a running workflow's length on its branch is learned from its last passed runs, until it is stale", async () => {
  const running = pullNode({}, [checkRunNode("IN_PROGRESS", null), statusNode("PENDING")]);
  stub.exec = shell({ [Question.MERGES]: json(searchAnswer([[running], []])), [Question.RUNS]: json(RUNS) });
  await readGithub(settingsWith(), SINCE);
  assert.deepEqual(learnedLengths(), { "7@dev": 7 * MINUTE });
  assert.equal(recorded.executed[1][1][1], "repos/example/storefront/actions/workflows/7/runs?status=success&per_page=5"
    + "&branch=dev");
  await readGithub(settingsWith(), SINCE);
  assert.equal(asked(recorded, Question.RUNS), 1);
  clock.advance(DURATION_TTL_MS);
  await readGithub(settingsWith(), SINCE);
  assert.equal(asked(recorded, Question.RUNS), 2);
});

test("a workflow whose runs cannot be read, or have no length, is learned as 0, not to be asked soon", async () => {
  const running = pullNode({}, [checkRunNode("IN_PROGRESS", null)]);
  stub.exec = shell({ [Question.MERGES]: json(searchAnswer([[running], []])), [Question.RUNS]: failed("HTTP 404") });
  await readGithub(settingsWith(), SINCE);
  assert.deepEqual(learnedLengths(), { "7@dev": 0 });
  setShared(StoreKey.DURATIONS, {});
  stub.exec = shell({ [Question.MERGES]: json(searchAnswer([[running], []])), [Question.RUNS]: json({}) });
  await readGithub(settingsWith(), SINCE);
  assert.deepEqual(learnedLengths(), { "7@dev": 0 });
});

test("GitLab's merges come with the pipeline each started and how long their branch's pipelines take", async () => {
  stub.exec = shell({
    [Question.GROUPS]: json({ data: { currentUser: { groups: { nodes: [{ fullPath: "example" }] } } } }),
    [Question.GITLAB_MERGES]: json(gitlabMergesAnswer([[mergeRequestNode()], []])),
    [Question.PIPELINES]: json(pipelinesAnswer({ id: PIPELINE_ID, status: "FAILED",
      path: "/example/rewards/-/pipelines/77", startedAt: ago(5) }, [420])),
  });
  const gitlab = { host: "", groups: [] };
  const { deploys, login } = await readGitlab(settingsWith(), gitlab, SINCE);
  assert.equal(login, null);
  assert.deepEqual(deploys, [gitlabDeploy({ mergedAt: deploys[0].mergedAt, job: null })]);
  assert.deepEqual(learnedLengths(), { "gitlab:example/rewards@dev": 7 * MINUTE });
  assert.match(recorded.executed[1][1][3], /g1_0: group\(fullPath: "example"\)/);
  await readGitlab(settingsWith(), gitlab, SINCE);
  assert.equal(asked(recorded, Question.GROUPS), 1, "your groups are asked once a day");
  clock.advance(OWNERS_TTL_MS);
  await readGitlab(settingsWith(), gitlab, SINCE);
  assert.equal(asked(recorded, Question.GROUPS), 2);
});

test("GitLab's groups come from the settings, and none are asked without a release environment", async () => {
  stub.exec = shell({ [Question.GITLAB_MERGES]: json(gitlabMergesAnswer([[], []])) });
  await readGitlab(settingsWith(), { host: "", groups: ["example-labs"] }, SINCE);
  assert.match(recorded.executed[0][1][3], /g1_0: group\(fullPath: "example-labs"\)/);
  await readGitlab(settingsWith({ environments: [STAGING] }), { host: "", groups: [] }, SINCE);
  assert.doesNotMatch(recorded.executed[1][1][3], /group\(/);
  assert.equal(asked(recorded, Question.GROUPS), 0);
  assert.equal(asked(recorded, Question.PIPELINES), 0, "no merges, no pipelines to ask for");
});

test("a GitLab pipeline whose branch has no passed one learns no length", async () => {
  stub.exec = shell({ [Question.GITLAB_MERGES]: json(gitlabMergesAnswer([[mergeRequestNode()]])),
    [Question.PIPELINES]: json(pipelinesAnswer(null)) });
  const { deploys } = await readGitlab(settingsWith({ environments: [STAGING] }), { host: "", groups: [] }, SINCE);
  assert.deepEqual(deploys[0].checks, []);
  assert.deepEqual(learnedLengths(), {});
});

test("GitLab's pipelines are asked for eight merges at a time, and each merge gets its deploy job", async () => {
  const nodes = Array.from({ length: 9 }, (_, nth) => mergeRequestNode({ iid: String(nth),
    webUrl: `${MERGE_URL}${nth}` }));
  const job = { id: "gid://gitlab/Ci::Build/5", status: "MANUAL", expandedEnvironmentName: "staging" };
  const project = { branch: { nodes: [{ status: "MANUAL", jobs: { nodes: [job] } }] }, recent: { nodes: [] } };
  const answer = { data: Object.fromEntries(Array.from({ length: 8 }, (_, nth) => [`d${nth}`, project])) };
  stub.exec = shell({ [Question.GITLAB_MERGES]: json(gitlabMergesAnswer([nodes])),
    [Question.PIPELINES]: json(answer) });
  const { deploys } = await readGitlab(settingsWith({ environments: [STAGING] }), { host: "", groups: [] }, SINCE);
  assert.equal(asked(recorded, Question.PIPELINES), 2);
  assert.match(recorded.executed[1][1][3], /d7: project/);
  assert.doesNotMatch(recorded.executed[2][1][3], /d1: project/);
  assert.deepEqual(deploys.map((deploy) => deploy.job?.run), Array(9).fill(Run.MERGED));
});

test("a squashed merge request's pipeline is that of its squash commit, asked once per project", async () => {
  const squashed = mergeRequestNode({ mergeCommitSha: null, squashOnMerge: true });
  const unsquashed = mergeRequestNode({ iid: "541", webUrl: `${MERGE_URL}1`, mergeCommitSha: null,
    squashOnMerge: true });
  const elsewhere = mergeRequestNode({ iid: "77", webUrl: "https://gitlab.com/example/loyalty/-/merge_requests/77",
    mergeCommitSha: null, squashOnMerge: true, project: { fullPath: "example/loyalty", path: "loyalty" } });
  const rewards = [{ iid: 540, squash_commit_sha: "fed789", sha: "def456" },
    { iid: 541, squash_commit_sha: null, sha: "def456" }];
  stub.exec = shell({ [Question.GITLAB_MERGES]: json(gitlabMergesAnswer([[squashed, unsquashed, elsewhere]])),
    [Question.MERGE_REQUEST]: (/** @type {string[]} */ args) => json(args[1].includes("rewards") ? rewards : []),
    [Question.PIPELINES]: json({ data: {} }) });
  const settings = settingsWith({ environments: [STAGING] });
  const gitlab = { host: "", groups: [] };
  const { deploys } = await readGitlab(settings, gitlab, SINCE);
  assert.deepEqual(deploys.map((deploy) => deploy.sha), ["fed789", "def456", null],
    "one the project's setting changed since, which was not squashed, landed as its head");
  assert.deepEqual(recorded.executed.filter(([, args]) => args[1].startsWith("projects/")).map(([, args]) => args[1]),
    ["projects/example%2Frewards/merge_requests?iids[]=540&iids[]=541&per_page=100",
      "projects/example%2Floyalty/merge_requests?iids[]=77&per_page=100"]);
  assert.match(recorded.executed.at(-1)?.[1][3] ?? "", /branch: pipelines\(ref: "dev", sha: "fed789"/);
  await readGitlab(settings, gitlab, SINCE);
  assert.equal(asked(recorded, Question.MERGE_REQUEST), 3, "each is asked once, unless its answer left it out");
  assert.match(recorded.executed.filter(([, args]) => args[1].startsWith("projects/")).at(-1)?.[1][1] ?? "",
    /loyalty\/merge_requests\?iids\[\]=77&/);
  clock.advance(MERGED_TTL_MS);
  stub.exec = shell({ [Question.GITLAB_MERGES]: json(gitlabMergesAnswer([[squashed]])),
    [Question.MERGE_REQUEST]: failed("HTTP 502"), [Question.PIPELINES]: json({ data: {} }) });
  const { deploys: [unread] } = await readGitlab(settings, gitlab, SINCE);
  await readGitlab(settings, gitlab, SINCE);
  assert.equal(unread.sha, null);
  assert.equal(asked(recorded, Question.MERGE_REQUEST), 5, "a failed question is asked again on the next read");
});

test("a deploy job is played on the settings' GitLab, and GitLab's refusal is an error", async () => {
  const job = { id: "gid://gitlab/Ci::Build/5", run: Run.MERGED, playable: true };
  stub.exec = shell({ [Question.PLAY]: json({ data: { jobPlay: { errors: [] } } }) });
  await playDeployJob(job, settingsWith({ gitlab: false }));
  assert.match(recorded.executed[0][1][3], /jobPlay\(input: \{ id: "gid:\/\/gitlab\/Ci::Build\/5" \}\)/);
  stub.exec = shell({ "glab api graphql --hostname gitlab.example.com -f query=mutation":
    json({ data: { jobPlay: { errors: ["Unplayable job"] } } }) });
  await assert.rejects(playDeployJob(job, settingsWith({ gitlab: { host: "gitlab.example.com" } })),
    /^Error: Unplayable job$/);
});

test("a site that reads well gives its merges and no error", async () => {
  const deploys = [githubDeploy()];
  assert.deepEqual(await settle(async () => ({ deploys, login: "ana" }), Site.GITHUB, null),
    { deploys, login: "ana", error: null, missing: false });
});

test("a site whose read fails keeps the merges it read last time, and names its error", async () => {
  const previous = { fetchedAt: NOW, login: "ana", deploys: [githubDeploy(), gitlabDeploy()], error: null };
  const offline = await settle(async () => { throw new Error("HTTP 502"); }, Site.GITLAB, previous);
  assert.deepEqual(offline, { deploys: [gitlabDeploy()], login: null, error: "HTTP 502", missing: false });
  const absent = await settle(async () => { throw new MissingTool("Install gh"); }, Site.GITHUB, previous);
  assert.deepEqual([absent.deploys, absent.error, absent.missing], [[githubDeploy()], "Install gh", true]);
  const odd = await settle(() => Promise.reject("timed out"), Site.GITHUB, null);
  assert.deepEqual(odd, { deploys: [], login: null, error: "timed out", missing: false });
});

test("a failed GitLab pipeline's jobs are asked for, and its pipeline stands for them if none", async () => {
  const jobs = { data: { project: { pipeline: { jobs: { nodes: [{ name: "rspec", webPath: "/example/rewards/-/jobs/31",
    allowFailure: false }] } } } } };
  stub.exec = shell({ "glab api graphql --hostname gitlab.example.com -f query={ project(": json(jobs) });
  const settings = settingsWith({ gitlab: { host: "gitlab.example.com" } });
  assert.deepEqual(await failedGitlabJobs(gitlabDeploy(), settings),
    { jobs: ["https://gitlab.com/example/rewards/-/jobs/31"], pipelines: [PIPELINE_URL] });
  assert.deepEqual(recorded.executed[0][1].slice(0, 4), ["api", "graphql", "--hostname", "gitlab.example.com"]);
  stub.exec = shell({ [Question.JOBS]: json({ data: { project: null } }) });
  assert.deepEqual(await failedGitlabJobs(gitlabDeploy(), settingsWith({ gitlab: false })),
    { jobs: [PIPELINE_URL], pipelines: [PIPELINE_URL] });
  assert.deepEqual(recorded.executed[1][1].slice(0, 3), ["api", "graphql", "-f"], "gitlab.com, when GitLab is off");
  stub.exec = shell({ [Question.JOBS]: failed("HTTP 500") });
  assert.deepEqual((await failedGitlabJobs(gitlabDeploy(), settings)).jobs, [PIPELINE_URL]);
});

test("a GitLab merge with no failed check takes its first, and one with none its pipelines page", async () => {
  const passed = gitlabDeploy({ checks: [check({ url: PIPELINE_URL, runId: null })] });
  assert.deepEqual(await failedGitlabJobs(passed, settingsWith()), { jobs: [PIPELINE_URL], pipelines: [PIPELINE_URL] });
  const bare = gitlabDeploy({ checks: [] });
  assert.deepEqual(await failedGitlabJobs(bare, settingsWith()),
    { jobs: [`${MERGE_URL}/pipelines`], pipelines: [`${MERGE_URL}/pipelines`] });
  const unlinked = gitlabDeploy({ checks: [check({ run: Run.FAILED, url: null, runId: null })] });
  assert.deepEqual((await failedGitlabJobs(unlinked, settingsWith())).pipelines, [`${MERGE_URL}/pipelines`]);
  assert.equal(recorded.executed.length, 0, "no pipeline id, no question");
});

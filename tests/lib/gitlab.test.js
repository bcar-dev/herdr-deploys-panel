import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GROUPS_QUERY, PIPELINES_PER_QUERY, failedJobsQuery, gitlabMergesQuery, gitlabPipelinesQuery, gitlabWorkflow,
  mergeRequestsPath, playError, playJobMutation, readFailedJobs, readGitlabMerges, readGitlabPipeline, readGroups,
  readLandedCommits, readMergeRequest,
} from "../../mods/deploys/lib/gitlab.js";
import { reference } from "../../mods/deploys/lib/links.js";
import { Run, Site } from "../../mods/deploys/lib/model.js";
import { pipeline } from "../../mods/deploys/lib/pipeline.js";
import {
  NOW, PRODUCTION, STAGING, ago, gitlabDeploy, gitlabMergesAnswer, mergeRequestNode, pipelinesAnswer,
} from "../fixtures/merges.js";

const ENVIRONMENTS = [STAGING, PRODUCTION];
const SINCE = "2026-12-11T11:00:00Z";
const RELEASE_URL = "https://gitlab.com/example/rewards/-/merge_requests/545";

/**
 * A release merge request, from dev into main, with commits by these people
 * @param {string[]} authors
 * @param {Record<string, unknown>} [overrides]
 */
function releaseNode(authors, overrides = {}) {
  return mergeRequestNode({ iid: "545", webUrl: RELEASE_URL, sourceBranch: "dev", targetBranch: "main",
    assignees: { nodes: [] },
    commitsWithoutMergeCommits: { nodes: authors.map((username) => ({ author: { username } })) },
    ...overrides });
}

test("GitLab is asked for your assigned merges from any branch per environment, and for your groups' releases", () => {
  const query = gitlabMergesQuery(ENVIRONMENTS, ["example", "example-labs"], SINCE);
  assert.match(query,
    /a0: assignedMergeRequests\(state: merged, targetBranches: \["dev"\], mergedAfter: "2026-12-11T11:00:00Z"/);
  assert.match(query, /a1: assignedMergeRequests\(state: merged, targetBranches: \["main"\]/);
  assert.match(query, /g1_0: group\(fullPath: "example"\) \{ mergeRequests\(state: merged, sourceBranches: \["dev"\]/);
  assert.match(query, /g1_1: group\(fullPath: "example-labs"\)/);
  assert.doesNotMatch(query, /g0_0/);
});

test("on GitLab, a merge into dev counts when assigned to you, and a release when it carries your commit", () => {
  const mine = mergeRequestNode();
  const release = releaseNode(["someone", "Sofia"]);
  const foreign = releaseNode(["someone"], { iid: "546", webUrl: `${RELEASE_URL}6` });
  const answer = { data: { currentUser: { username: "sofia", a0: { nodes: [mine, null, mine] }, a1: { nodes: [] } },
    g1_0: { mergeRequests: { nodes: [release, foreign] } } } };
  const { username, deploys } = readGitlabMerges(answer, ENVIRONMENTS, ["example", "example-labs"]);
  assert.equal(username, "sofia");
  assert.deepEqual(deploys.map((deploy) => [reference(deploy), deploy.environment, deploy.release]),
    [["!540", "staging", false], ["!545", "production", true]]);
  assert.deepEqual(deploys[0], gitlabDeploy({ checks: [], mergedAt: deploys[0].mergedAt }));
});

test("a merge with only your commit is yours only when it is a release, from dev into main", () => {
  const commits = { nodes: [{ author: {} }, { author: { username: "sofia" } }] };
  const node = mergeRequestNode({ assignees: { nodes: [] }, commitsWithoutMergeCommits: commits });
  assert.equal(readMergeRequest(node, STAGING, "sofia").mine, false);
  assert.equal(readMergeRequest(node, PRODUCTION, "sofia").mine, false);
  const release = readMergeRequest({ ...node, sourceBranch: "dev", targetBranch: "main" }, PRODUCTION, "sofia");
  assert.deepEqual([release.mine, release.release], [true, true]);
});

test("a merge request assigned to you straight into main deploys to production as a plain merge", () => {
  const direct = mergeRequestNode({ sourceBranch: "hotfix-540", targetBranch: "main" });
  const answer = gitlabMergesAnswer([[], [direct]]);
  const { deploys } = readGitlabMerges(answer, ENVIRONMENTS, ["example"]);
  assert.deepEqual(deploys.map((deploy) => [reference(deploy), deploy.environment, deploy.release]),
    [["!540", "production", false]]);
});

test("a merge request read without its optional fields keeps what it has", () => {
  const node = mergeRequestNode({ author: null, assignees: undefined, mergeCommitSha: null,
    project: { fullPath: "rewards", path: "rewards" } });
  const deploy = readMergeRequest(node, STAGING, "sofia");
  assert.deepEqual([deploy.author, deploy.assignees, deploy.sha, deploy.owner, deploy.site],
    [null, [], "def456", "", Site.GITLAB]);
  const unpiped = mergeRequestNode({ mergeCommitSha: null, diffHeadSha: null });
  assert.equal(readMergeRequest(unpiped, STAGING, "sofia").sha, null);
  assert.deepEqual(readGitlabMerges(null, ENVIRONMENTS, []), { username: "", deploys: [] });
});

test("releases are searched in your top-level groups", () => {
  assert.match(GROUPS_QUERY, /currentUser \{ groups/);
  const groups = [{ fullPath: "example" }, { fullPath: "example/backend" }];
  const answer = { data: { currentUser: { groups: { nodes: groups } } } };
  assert.deepEqual(readGroups(answer), ["example"]);
  assert.deepEqual(readGroups({}), []);
});

test("a merge's pipeline is the one its commit's push to its branch started, with the branch's passed ones", () => {
  const query = gitlabPipelinesQuery([gitlabDeploy(), gitlabDeploy({ sha: null, nameWithOwner: "example/loyalty" })]);
  assert.ok(query.includes('d0: project(fullPath: "example/rewards") { branch: pipelines(ref: "dev", sha: "abc123",'
    + ' source: "push", first: 1) { nodes { id status path startedAt createdAt'));
  assert.match(query, /jobs \{ nodes \{ id status expandedEnvironmentName \} \}/,
    "with its jobs and their environment");
  assert.match(query, /recent: pipelines\(ref: "dev", status: SUCCESS, first: 5\)/);
  assert.match(query, /d1: project\(fullPath: "example\/loyalty"\) \{ recent:/);
  assert.equal(gitlabWorkflow(gitlabDeploy()), "gitlab:example/rewards");
});

test("on GitLab, a merge's pipeline gives its state, its branch's passed runs give the time left", () => {
  const deploy = gitlabDeploy({ url: "https://gitlab.example.com/example/rewards/-/merge_requests/540" });
  const answer = pipelinesAnswer({ id: "gid://gitlab/Ci::Pipeline/1", status: "RUNNING",
    path: "/example/rewards/-/pipelines/1", startedAt: ago(5) }, [500, 600, 700, 0]);
  const { checks, durationMs } = readGitlabPipeline(answer, 0, deploy);
  assert.equal(durationMs, 600_000);
  const page = "https://gitlab.example.com/example/rewards/-/pipelines/1";
  assert.deepEqual(checks, [{ name: "pipeline", run: Run.RUNNING, url: page, detailsUrl: page, startedAt: ago(5),
    workflow: "gitlab:example/rewards", runId: "gid://gitlab/Ci::Pipeline/1" }]);
  const state = pipeline({ ...deploy, checks }, { [String(checks[0].workflow)]: durationMs ?? 0 }, NOW);
  assert.deepEqual([state.run, state.left], [Run.RUNNING, 5 * 60_000]);
});

test("a pipeline waiting on a manual job counts as passed, a failed one as failed, and a new state as running", () => {
  /** @param {string} status */
  const runOf = (status) => readGitlabPipeline(pipelinesAnswer({ status }), 0, gitlabDeploy()).checks[0].run;
  assert.deepEqual(["MANUAL", "CANCELED", "SUCCESS", "FAILED", "WAITING_FOR_RESOURCE"].map(runOf),
    [Run.PASSED, Run.PASSED, Run.PASSED, Run.FAILED, Run.RUNNING]);
});

test("a pipeline with no page, no start or no id keeps what it has, and a merge with none has no checks", () => {
  const created = readGitlabPipeline(pipelinesAnswer({ status: "CREATED", createdAt: ago(1) }), 0, gitlabDeploy());
  assert.deepEqual([created.checks[0].url, created.checks[0].startedAt, created.checks[0].runId, created.durationMs],
    [null, ago(1), null, null]);
  assert.equal(readGitlabPipeline(pipelinesAnswer({ status: "CREATED" }), 0, gitlabDeploy()).checks[0].startedAt, null);
  const none = { checks: [], job: null, durationMs: null };
  assert.deepEqual(readGitlabPipeline(pipelinesAnswer(null), 0, gitlabDeploy()), none);
  assert.deepEqual(readGitlabPipeline(null, 0, gitlabDeploy()), none);
});

test("a merge with no commit has no pipeline to ask for, and the merges are asked for a few at a time", () => {
  const query = gitlabPipelinesQuery([gitlabDeploy(), gitlabDeploy({ sha: null })]);
  assert.equal(query.match(/branch: /g)?.length, 1);
  assert.equal(PIPELINES_PER_QUERY, 8);
});

/**
 * A pipelines answer whose pipeline has these jobs, each `[status, environment]`
 * @param {[string, string | null][]} jobs
 */
function jobsAnswer(jobs) {
  const nodes = jobs.map(([status, expandedEnvironmentName], nth) => ({ id: `gid://gitlab/Ci::Build/${status}-${nth}`,
    status, expandedEnvironmentName }));
  return pipelinesAnswer({ status: "SUCCESS", jobs: { nodes: [...nodes, null] } });
}

test("a merge's deploy job is its pipeline's job for its environment: one that deployed, deploying, or to play", () => {
  /** @param {[string, string | null][]} jobs */
  const jobOf = (jobs) => readGitlabPipeline(jobsAnswer(jobs), 0, gitlabDeploy()).job;
  /** @type {[string, string]} */
  const waiting = ["MANUAL", "staging"];
  assert.deepEqual(jobOf([["SUCCESS", null], waiting, ["MANUAL", "production"]]),
    { id: "gid://gitlab/Ci::Build/MANUAL-1", run: Run.MERGED, playable: true });
  assert.deepEqual(jobOf([waiting, ["SUCCESS", "staging"]]),
    { id: "gid://gitlab/Ci::Build/SUCCESS-1", run: Run.PASSED, playable: false });
  assert.equal(jobOf([waiting, ["PENDING", "staging"]])?.run, Run.RUNNING);
  assert.equal(jobOf([["CREATED", "staging"], waiting])?.id, "gid://gitlab/Ci::Build/MANUAL-1");
  assert.deepEqual(jobOf([["FAILED", "staging"]]), { id: "gid://gitlab/Ci::Build/FAILED-0", run: Run.MERGED,
    playable: false });
  assert.equal(jobOf([["SUCCESS", "review/back-540"]]), null, "no job deploys to staging");
  assert.equal(readGitlabPipeline(pipelinesAnswer({ status: "SUCCESS" }), 0, gitlabDeploy()).job, null);
});

test("a merge request squashed on merge leaves its commit to the REST API, which names the commit it landed as", () => {
  assert.match(gitlabMergesQuery([STAGING], [], SINCE), /diffHeadSha\s+squashOnMerge /);
  /** @param {Record<string, unknown>} overrides */
  const shaOf = (overrides) => readMergeRequest(mergeRequestNode(overrides), STAGING, "sofia").sha;
  assert.equal(shaOf({ mergeCommitSha: null, squashOnMerge: true }), null);
  assert.equal(shaOf({ squashOnMerge: true }), "abc123", "a merge commit is the commit, squashed or not");
  assert.equal(shaOf({ mergeCommitSha: null, squash: true }), "def456",
    "a request that asked to be squashed in a project that never squashes landed as its head");
});

test("a project's merge requests are listed by their numbers, and each names the commit it landed as", () => {
  assert.equal(mergeRequestsPath("example/back end", [540, 541]),
    "projects/example%2Fback%20end/merge_requests?iids[]=540&iids[]=541&per_page=100");
  const landed = readLandedCommits([
    { iid: 540, merge_commit_sha: "abc123", squash_commit_sha: "fed789", sha: "def456" },
    { iid: 541, merge_commit_sha: null, squash_commit_sha: "fed789", sha: "def456" },
    { iid: 542, merge_commit_sha: null, squash_commit_sha: null, sha: "def456" },
    { iid: 543 },
  ]);
  assert.deepEqual([...landed], [[540, "abc123"], [541, "fed789"], [542, "def456"], [543, null]],
    "the merge commit, else the squash commit, else the head a fast-forward merge lands as");
  assert.equal(readLandedCommits(null).size, 0, "a failed question lists none");
});

test("a deploy job is played by its id, and GitLab's error says why it did not play", () => {
  assert.equal(playJobMutation("gid://gitlab/Ci::Build/12"),
    'mutation { jobPlay(input: { id: "gid://gitlab/Ci::Build/12" }) { errors } }');
  assert.equal(playError({ data: { jobPlay: { errors: [] } } }), null);
  assert.equal(playError({ data: { jobPlay: { errors: ["Unplayable job"] } } }), "Unplayable job");
  assert.equal(playError({ data: { jobPlay: null }, errors: [{ message: "not allowed" }] }), "not allowed");
  assert.equal(playError(null), null);
});

test("on GitLab, the pipeline's failed jobs are asked for, leaving out those allowed to fail", () => {
  assert.equal(failedJobsQuery("example/rewards", "gid://gitlab/Ci::Pipeline/540"),
    '{ project(fullPath: "example/rewards") { pipeline(id: "gid://gitlab/Ci::Pipeline/540") {'
    + " jobs(statuses: [FAILED]) { nodes { name webPath allowFailure } } } } }");
  const answer = { data: { project: { pipeline: { jobs: { nodes: [
    { name: "rspec", webPath: "/example/rewards/-/jobs/31", allowFailure: false },
    { name: "audit", webPath: "/example/rewards/-/jobs/32", allowFailure: true },
    { name: "lint", webPath: null, allowFailure: false },
  ] } } } } };
  assert.deepEqual(readFailedJobs(answer, "https://gitlab.com"),
    ["https://gitlab.com/example/rewards/-/jobs/31", "lint"]);
  assert.deepEqual(readFailedJobs({ errors: [{ message: "no" }] }, "https://gitlab.com"), []);
});

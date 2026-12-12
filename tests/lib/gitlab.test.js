import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GROUPS_QUERY, failedJobsQuery, gitlabMergesQuery, gitlabPipelinesQuery, gitlabWorkflow, readFailedJobs,
  readGitlabMerges, readGitlabPipeline, readGroups, readMergeRequest,
} from "../../mods/deploys/lib/gitlab.js";
import { reference } from "../../mods/deploys/lib/links.js";
import { Run, Site } from "../../mods/deploys/lib/model.js";
import { pipeline } from "../../mods/deploys/lib/pipeline.js";
import {
  NOW, PRODUCTION, STAGING, ago, gitlabDeploy, gitlabMergesAnswer, mergeRequestNode,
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

/**
 * A pipelines answer for the first merge
 * @param {Record<string, unknown> | null} run
 * @param {number[]} [durations] the branch's last passed pipelines, in seconds
 */
function pipelinesAnswer(run, durations = []) {
  return { data: { d0: { pipeline: run, recent: { nodes: durations.map((duration) => ({ duration })) } } } };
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

test("each merge's pipeline is asked for by its commit, with its branch's last passed pipelines", () => {
  const query = gitlabPipelinesQuery([gitlabDeploy(), gitlabDeploy({ sha: null, nameWithOwner: "example/loyalty" })]);
  assert.match(query, /d0: project\(fullPath: "example\/rewards"\) \{ pipeline\(sha: "abc123"\) \{ id status path/);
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
  assert.deepEqual(readGitlabPipeline(pipelinesAnswer(null), 0, gitlabDeploy()), { checks: [], durationMs: null });
  assert.deepEqual(readGitlabPipeline(null, 0, gitlabDeploy()), { checks: [], durationMs: null });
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

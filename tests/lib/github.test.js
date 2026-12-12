import { test } from "node:test";
import assert from "node:assert/strict";
import {
  OWNERS_QUERY, commitsQuery, failedGithubJobs, hasCommitBy, isAssignee, mergesQuery, passedRunsPath, readDeploy,
  readOwners, runLengths, searchNodes, searchesFor,
} from "../../mods/deploys/lib/github.js";
import { Run, Site } from "../../mods/deploys/lib/model.js";
import {
  PRODUCTION, PULL_URL, RUN_URL, STAGING, WORKFLOW, ago, check, checkRunNode, githubDeploy, pullNode, statusNode,
} from "../fixtures/merges.js";

/**
 * The run of a merge with one check, as read from GitHub's answer
 * @param {Record<string, unknown>} context
 */
function runOf(context) {
  return readDeploy(pullNode({}, [context]), STAGING).checks[0].run;
}

test("an environment searches your merges from any branch, and production also every release from dev", () => {
  assert.deepEqual(searchesFor(PRODUCTION, "2026-12-11T11:00:00Z", ["example", "ana-dev"]), [
    "is:pr is:merged base:main assignee:@me merged:>=2026-12-11T11:00:00Z user:example user:ana-dev",
    "is:pr is:merged base:main head:dev merged:>=2026-12-11T11:00:00Z user:example user:ana-dev",
  ]);
  assert.deepEqual(searchesFor(STAGING, "2026-12-11T11:00:00Z", []),
    ["is:pr is:merged base:dev assignee:@me merged:>=2026-12-11T11:00:00Z"]);
  assert.match(mergesQuery(["a", "b"]), /^\{ viewer \{ login \} e0: search\(query: "a".*\n.*e1: search\(query: "b"/s);
});

test("each environment's search answer gives its merged pull requests, leaving out empty nodes", () => {
  const answer = { data: { e0: { nodes: [pullNode(), {}, null] } } };
  assert.deepEqual(searchNodes(answer, 0).map((node) => node.url), [PULL_URL]);
  assert.deepEqual(searchNodes(answer, 1), []);
});

test("a merged pull request reads as a deploy to its environment, with its checks", () => {
  const deploy = readDeploy(pullNode({}, [checkRunNode("COMPLETED", "SUCCESS")]), STAGING);
  assert.deepEqual(deploy, githubDeploy({ mergedAt: deploy.mergedAt }));
  const release = readDeploy(pullNode({ author: null, assignees: undefined, mergeCommit: null, headRefName: "dev" }),
    PRODUCTION);
  assert.deepEqual([release.author, release.assignees, release.checks, release.release, release.site],
    [null, [], [], true, Site.GITHUB]);
});

test("a merge into production from another branch than dev is a plain merge, not a release", () => {
  const direct = readDeploy(pullNode({ baseRefName: "main", headRefName: "fix-checkout-total" }), PRODUCTION);
  assert.deepEqual([direct.environment, direct.release], ["production", false]);
});

test("a check run is running until it completes, then failed, passed, or running for a conclusion GitHub adds", () => {
  assert.equal(runOf(checkRunNode("IN_PROGRESS", null)), Run.RUNNING);
  assert.equal(runOf(checkRunNode("COMPLETED", "TIMED_OUT")), Run.FAILED);
  assert.equal(runOf(checkRunNode("COMPLETED", "CANCELLED")), Run.PASSED, "a cancelled run left nothing broken");
  assert.equal(runOf(checkRunNode("COMPLETED", "SOMETHING_NEW")), Run.RUNNING);
});

test("a commit status passes on success, fails on failure or error, and runs otherwise", () => {
  assert.equal(runOf(statusNode("SUCCESS")), Run.PASSED);
  assert.equal(runOf(statusNode("ERROR")), Run.FAILED);
  assert.equal(runOf(statusNode("PENDING")), Run.RUNNING);
});

test("a check takes its workflow run's page, else its own, and its name, else its context's", () => {
  const status = readDeploy(pullNode({}, [statusNode("SUCCESS")]), STAGING).checks[0];
  assert.deepEqual(status, { name: "ci/deploy", run: Run.PASSED, url: "https://ci.example.com/build/4",
    detailsUrl: "https://ci.example.com/build/4", startedAt: ago(6), workflow: null, runId: null });
  const bare = readDeploy(pullNode({}, [{ __typename: "CheckRun", status: "QUEUED" }]), STAGING).checks[0];
  assert.deepEqual(bare, { name: "check", run: Run.RUNNING, url: null, detailsUrl: null, startedAt: null,
    workflow: null, runId: null });
  const run = readDeploy(pullNode({}, [checkRunNode("COMPLETED", "SUCCESS")]), STAGING).checks[0];
  assert.deepEqual([run.url, run.detailsUrl, run.workflow, run.runId], [RUN_URL, `${RUN_URL}/job/31`, WORKFLOW, 9]);
});

test("a merge is yours when you are its assignee, not when you only wrote it", () => {
  assert.equal(isAssignee(githubDeploy({ assignees: ["ana-dev"] }), "ANA-dev"), true);
  assert.equal(isAssignee(githubDeploy({ author: "ana-dev", assignees: ["lea"] }), "ana-dev"), false);
});

test("a release is yours when one of its commits is", () => {
  const pulls = [{ owner: "example", repo: "storefront", number: 97 }];
  assert.match(commitsQuery(pulls),
    /c0: repository\(owner: "example", name: "storefront"\) \{ pullRequest\(number: 97\)/);
  const answer = { data: { c0: { pullRequest: { first: { nodes: [
    { commit: { authors: { nodes: [{ user: { login: "lea" } }] } } },
    { commit: { authors: { nodes: [{ user: null }, { user: { login: "ana-dev" } }] } } },
    { commit: null },
  ] }, last: { nodes: [{ commit: { authors: { nodes: [{ user: { login: "noor" } }] } } }] } } } } };
  assert.equal(hasCommitBy(answer, 0, "Ana-Dev"), true);
  assert.equal(hasCommitBy(answer, 0, "noor"), true, "the last commits count too");
  assert.equal(hasCommitBy(answer, 0, "someone"), false);
  assert.equal(hasCommitBy({ data: { c0: { pullRequest: {} } } }, 0, "ana-dev"), false);
  assert.equal(hasCommitBy(null, 0, "ana-dev"), false);
});

test("the accounts searched are your login and your organizations'", () => {
  assert.match(OWNERS_QUERY, /viewer \{ login organizations/);
  const answer = { data: { viewer: { login: "ana-dev", organizations: { nodes: [{ login: "example" }] } } } };
  assert.deepEqual(readOwners(answer), ["ana-dev", "example"]);
});

test("a workflow's length is learned from its last passed runs on the branch", () => {
  assert.equal(passedRunsPath("example/storefront", WORKFLOW, "release/1", 5),
    "repos/example/storefront/actions/workflows/7/runs?status=success&per_page=5&branch=release%2F1");
  assert.deepEqual(runLengths({ workflow_runs: [
    { run_started_at: "2026-12-11T11:00:00Z", created_at: "2026-12-11T10:58:00Z", updated_at: "2026-12-11T11:06:00Z" },
    { created_at: "2026-12-11T10:00:00Z", updated_at: "2026-12-11T10:05:00Z" },
  ] }), [6 * 60_000, 5 * 60_000]);
  assert.deepEqual(runLengths({}), []);
});

test("on GitHub, the failed checks are the jobs and their workflow run the pipeline", () => {
  const deploy = githubDeploy({ checks: [check({ name: "unit", run: Run.FAILED }), check({ name: "lint" }),
    check({ name: "e2e", run: Run.FAILED, detailsUrl: `${RUN_URL}/job/33` })] });
  assert.deepEqual(failedGithubJobs(deploy),
    { jobs: [`${RUN_URL}/job/31`, `${RUN_URL}/job/33`], pipelines: [RUN_URL] });
  const status = githubDeploy({ checks: [check({ name: "ci/deploy", run: Run.FAILED, url: null, detailsUrl: null })] });
  assert.deepEqual(failedGithubJobs(status), { jobs: ["ci/deploy"], pipelines: [PULL_URL] });
  const detailed = githubDeploy({ checks: [check({ run: Run.FAILED, url: null,
    detailsUrl: "https://ci.example.com/4" })] });
  assert.deepEqual(failedGithubJobs(detailed).pipelines, ["https://ci.example.com/4"]);
});

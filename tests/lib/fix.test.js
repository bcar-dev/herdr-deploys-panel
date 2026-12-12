import { test } from "node:test";
import assert from "node:assert/strict";
import { fixBase, fixBranch, pipelinePrompt, slug, worktrees } from "../../mods/deploys/lib/fix.js";
import { failedGithubJobs } from "../../mods/deploys/lib/github.js";
import { Run } from "../../mods/deploys/lib/model.js";
import { DEFAULT_PIPELINE_PROMPT, readSettings } from "../../mods/deploys/lib/settings.js";
import { PULL_URL, RUN_URL, check, githubDeploy, gitlabDeploy } from "../fixtures/merges.js";

const SETTINGS = readSettings({});

/**
 * A pull request merged into dev whose unit tests failed and whose lint passed, in workflow run 9
 * @param {Partial<Deploy>} [overrides]
 */
function failedPull(overrides = {}) {
  return githubDeploy({ checks: [check({ name: "unit", run: Run.FAILED }),
    check({ name: "lint", detailsUrl: `${RUN_URL}/job/32` })], ...overrides });
}

test("a release's fix starts from the branch it came from, so production's goes through dev", () => {
  assert.equal(fixBase(SETTINGS, failedPull()), "dev");
  assert.equal(fixBase(SETTINGS, failedPull({ base: "main", environment: "production", release: true })), "dev");
  assert.equal(fixBase(SETTINGS, githubDeploy({ base: "preview", release: true })), "preview");
});

test("the fix of a merge straight into main starts from main", () => {
  assert.equal(fixBase(SETTINGS, failedPull({ base: "main", environment: "production" })), "main");
});

test("the fix's branch is named after the pipeline that failed, else after the merge", () => {
  assert.equal(fixBranch(failedPull()), "fix/dev-pipeline-9");
  assert.equal(fixBranch(gitlabDeploy()), "fix/dev-pipeline-77");
  assert.equal(fixBranch(githubDeploy({ checks: [] })), "fix/dev-pipeline-118");
  assert.equal(fixBranch(githubDeploy({ checks: [check({ run: Run.FAILED, runId: null })] })), "fix/dev-pipeline-118");
  assert.equal(fixBranch(githubDeploy({ base: "release/2026" })), "fix/release-2026-pipeline-118");
});

test("the first message names the failed jobs, their pipeline, the new branch and where it goes", () => {
  const merge = failedPull();
  assert.equal(pipelinePrompt(DEFAULT_PIPELINE_PROMPT, merge, failedGithubJobs(merge), "fix/dev-pipeline-9", "dev"),
    `Job ${RUN_URL}/job/31 on pipeline ${RUN_URL} is failing, investigate and fix on branch fix/dev-pipeline-9.`
    + ` It failed after ${PULL_URL} merged. fix/dev-pipeline-9 starts from dev: push it and open a pull request`
    + " into dev");
  assert.equal(pipelinePrompt("{request} for {repo}{number}: {title}, {unknown}", gitlabDeploy(),
    { jobs: [], pipelines: [] }, "b", "dev"),
    "merge request for example/rewards540: List a group's members, {unknown}");
});

test("a branch becomes a folder's name git and the file system both take", () => {
  assert.equal(slug("fix/dev-pipeline-9"), "fix-dev-pipeline-9");
  assert.equal(slug("café/été"), "café-été");
  assert.equal(slug("//"), "branch");
  assert.equal(slug(".."), "branch");
  assert.equal(slug("."), "branch");
});

test("the worktrees git lists are read with their branch, and one without a branch has none", () => {
  assert.deepEqual(worktrees("worktree /code/storefront\nHEAD abc\nbranch refs/heads/dev\n\n"
    + "worktree /wt/fix\nHEAD def\nbranch refs/heads/fix/dev-pipeline-9\n\n"
    + "worktree /wt/detached\nHEAD 123\ndetached\n\nbare\n"), [
    { path: "/code/storefront", branch: "dev" }, { path: "/wt/fix", branch: "fix/dev-pipeline-9" },
    { path: "/wt/detached", branch: null }]);
});

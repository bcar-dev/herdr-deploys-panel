import { test } from "node:test";
import assert from "node:assert/strict";
import { Run } from "../../mods/deploys/lib/model.js";
import { lengthKey, lengthsOn, pipeline, recent } from "../../mods/deploys/lib/pipeline.js";
import { MINUTE, NOW, RUN_URL, WORKFLOW, ago, check, githubDeploy } from "../fixtures/merges.js";

/** The usual length of the merges' workflow, which started five minutes ago */
const DURATIONS = { [WORKFLOW]: 15 * MINUTE };

test("a running pipeline says how long its slowest check has left, when each one's length and start are known", () => {
  const running = githubDeploy({ checks: [check({ run: Run.RUNNING }),
    check({ run: Run.RUNNING, startedAt: ago(2) })] });
  assert.deepEqual(pipeline(running, DURATIONS, NOW), { run: Run.RUNNING, url: RUN_URL, left: 13 * MINUTE,
    names: ["deploy", "deploy"] });
  assert.equal(pipeline(running, {}, NOW).left, null);
  const unstarted = githubDeploy({ checks: [check({ run: Run.RUNNING, startedAt: null })] });
  assert.equal(pipeline(unstarted, DURATIONS, NOW).left, null);
  const late = githubDeploy({ checks: [check({ run: Run.RUNNING, startedAt: ago(20) })] });
  assert.equal(pipeline(late, DURATIONS, NOW).left, null, "a run past its usual length has no time left to show");
});

test("a failed check fails the pipeline, which shows that check's page or its run's", () => {
  const failed = githubDeploy({ checks: [check(), check({ name: "unit", run: Run.FAILED }),
    check({ name: "e2e", run: Run.RUNNING })] });
  assert.deepEqual(pipeline(failed, {}, NOW), { run: Run.FAILED, url: `${RUN_URL}/job/31`, left: null,
    names: ["unit"] });
  const bare = githubDeploy({ checks: [check({ run: Run.FAILED, detailsUrl: null })] });
  assert.equal(pipeline(bare, {}, NOW).url, RUN_URL);
});

test("a pipeline whose checks all ended well passed", () => {
  assert.deepEqual(pipeline(githubDeploy(), {}, NOW), { run: Run.PASSED, url: RUN_URL, left: null, names: ["deploy"] });
});

test("a pipeline that ended well is merged until its deploy job ran, and deploying while the job runs", () => {
  /** @param {string} run */
  const withJob = (run) => pipeline(githubDeploy({ job: { id: "gid://gitlab/Ci::Build/1", run, playable: false } }),
    {}, NOW);
  assert.deepEqual(withJob(Run.MERGED), { run: Run.MERGED, url: RUN_URL, left: null, names: ["deploy"] });
  assert.equal(withJob(Run.RUNNING).run, Run.RUNNING);
  assert.equal(withJob(Run.PASSED).run, Run.PASSED);
  const failed = githubDeploy({ checks: [check({ run: Run.FAILED })],
    job: { id: "gid://gitlab/Ci::Build/1", run: Run.MERGED, playable: true } });
  assert.equal(pipeline(failed, {}, NOW).run, Run.FAILED, "a failed pipeline still shows failed");
});

test("a merge with no checks is pending for five minutes, then has none", () => {
  assert.equal(pipeline(githubDeploy({ checks: [], mergedAt: ago(2) }), {}, NOW).run, Run.PENDING);
  assert.deepEqual(pipeline(githubDeploy({ checks: [], mergedAt: ago(12) }), {}, NOW),
    { run: Run.NONE, url: null, left: null, names: [] });
});

test("only the window's deploys show, newest first", () => {
  const old = githubDeploy({ mergedAt: ago(90), url: "a" });
  const fresh = githubDeploy({ mergedAt: ago(10), url: "b" });
  const fresher = githubDeploy({ mergedAt: ago(5), url: "c" });
  const edge = githubDeploy({ mergedAt: ago(60), url: "d" });
  assert.deepEqual(recent([old, fresh, edge, fresher], 60, NOW).map((deploy) => deploy.url), ["c", "b", "d"]);
});

test("a workflow's length is learned per branch, and read back for that branch", () => {
  const known = { [lengthKey(WORKFLOW, "dev")]: 5 * MINUTE, [lengthKey(WORKFLOW, "main")]: 8 * MINUTE,
    [lengthKey("gitlab:example/rewards", "dev")]: 4 * MINUTE };
  assert.equal(lengthKey(WORKFLOW, "dev"), "7@dev");
  assert.deepEqual(lengthsOn(known, "dev"), { [WORKFLOW]: 5 * MINUTE, "gitlab:example/rewards": 4 * MINUTE });
  assert.deepEqual(lengthsOn(known, "preview"), {});
});

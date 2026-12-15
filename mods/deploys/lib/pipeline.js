import { Run } from "./model.js";

/** A merge with no pipeline yet is starting for this long, then it has none */
const STARTING_MS = 5 * 60_000;
const MINUTE_MS = 60_000;

/**
 * @param {DeployCheck[]} checks
 * @param {string} run
 */
function withRun(checks, run) {
  return checks.filter((check) => check.run === run);
}

/**
 * How long the slowest running check has left, in ms. Null when a check's usual length or start is not known, or when
 * the time is up
 * @param {DeployCheck[]} running
 * @param {Record<string, number>} durations
 * @param {number} now
 */
function timeLeft(running, durations, now) {
  let left = -Infinity;
  for (const check of running) {
    const need = durations[String(check.workflow)];
    if (!(need > 0) || !check.startedAt) return null;
    left = Math.max(left, need - (now - Date.parse(check.startedAt)));
  }
  return left > 0 ? left : null;
}

/**
 * Whether a merge has no pipeline yet but merged a moment ago, so it may still start one
 * @param {Deploy} deploy
 * @param {number} now
 */
export function isStarting(deploy, now) {
  return !deploy.checks.length && now - Date.parse(deploy.mergedAt) < STARTING_MS;
}

/**
 * The post-merge pipeline in one state. Running has the time left when it is known, and failed has the run that broke.
 * Passed, merged, pending and none are the others. Merged is a pipeline that ended well while its deploy job has not
 * run, and pending a merge of a moment ago with no run yet
 * @param {Deploy} deploy
 * @param {Record<string, number>} durations workflow id to the median length of its passed runs on this branch, in ms
 * @param {number} now
 * @return {PipelineState}
 */
export function pipeline(deploy, durations, now) {
  const { checks } = deploy;
  if (!checks.length) {
    return { run: isStarting(deploy, now) ? Run.PENDING : Run.NONE, url: null, left: null, names: [] };
  }
  const failed = withRun(checks, Run.FAILED);
  if (failed.length) {
    return { run: Run.FAILED, url: failed[0].detailsUrl ?? failed[0].url, left: null,
      names: failed.map((check) => check.name) };
  }
  const running = withRun(checks, Run.RUNNING);
  if (running.length) {
    return { run: Run.RUNNING, url: running[0].url, left: timeLeft(running, durations, now),
      names: running.map((check) => check.name) };
  }
  // A GitLab merge is deployed once its deploy job is: until then it is merged, or deploying while the job runs
  const run = deploy.job && deploy.job.run !== Run.PASSED ? deploy.job.run : Run.PASSED;
  return { run, url: checks[0].url, left: null, names: checks.map((check) => check.name) };
}

/**
 * The deploys still inside the window, newest first
 * @param {Deploy[]} deploys
 * @param {number} windowMinutes
 * @param {number} now
 */
export function recent(deploys, windowMinutes, now) {
  return deploys.filter((deploy) => now - Date.parse(deploy.mergedAt) <= windowMinutes * MINUTE_MS)
    .sort((a, b) => Date.parse(b.mergedAt) - Date.parse(a.mergedAt));
}

/**
 * The lengths learned on one branch, by workflow id, from lengths keyed "workflow@branch"
 * @param {Record<string, number>} known
 * @param {string} branch
 * @return {Record<string, number>}
 */
export function lengthsOn(known, branch) {
  /** @type {Record<string, number>} */
  const lengths = {};
  for (const [key, ms] of Object.entries(known)) {
    const [workflow, base] = key.split("@");
    if (base === branch) lengths[workflow] = ms;
  }
  return lengths;
}

/**
 * The key a workflow's length on a branch is learned under
 * @param {number | string} workflow
 * @param {string} branch
 */
export function lengthKey(workflow, branch) {
  return `${workflow}@${branch}`;
}

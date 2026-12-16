import { setShared, shared, window } from "herdr";
import { FAST_REFRESH_MS, GH_TIMEOUT_MS, REFRESH_MS } from "./config.js";
import { Ask, Run, Site } from "./lib/model.js";
import { isStarting, lengthsOn } from "./lib/pipeline.js";
import { learnedLengths, readGithub, readGitlab, settle } from "./sources.js";

/**
 * The keys of the mod's shared state in Herdr. Every block of the mod reads them. WORK keeps its first name,
 * "deploys/busy", so a running copy of an older build still reads it
 */
const Key = Object.freeze({
  DATA: "deploys/data",
  FETCHING: "deploys/fetching",
  FIXES: "deploys/fixes",
  FIX_SERVED: "deploys/fix-served",
  WINDOW: "deploys/window",
  WORK: "deploys/busy",
});
/** How many agent requests the queue keeps */
const FIXES_KEPT = 10;
/** A read that has run this many times the tools' timeout has stalled, and another may start */
const STALLED_AFTER = 3;
const MINUTE_MS = 60_000;
/** What a site that is turned off reads */
const OFF = Object.freeze({ deploys: [], login: null, error: null, missing: true });

/** @return {DeployData | null} */
export function data() {
  return /** @type {DeployData | null} */ (shared(Key.DATA) ?? null);
}

/**
 * The settings in a button block's props: all of them but `part` and `block`, which place the block, with the window
 * the panel's slider chose in place of `window_minutes`. The button reads with them and every list shows them, so all
 * follow the slider
 * @param {Record<string, unknown> | null | undefined} props
 * @return {Record<string, unknown>}
 */
export function settingsIn(props) {
  const { part: _part, block: _block, ...settings } = props ?? {};
  const minutes = Number(shared(Key.WINDOW));
  return minutes > 0 ? { ...settings, window_minutes: minutes } : settings;
}

/**
 * Keeps the window the slider chose. Herdr keeps it across restarts
 * @param {number} minutes
 */
export function chooseWindow(minutes) {
  setShared(Key.WINDOW, minutes);
}

/**
 * The lengths that apply to one deploy, as workflow id to ms, on its base branch
 * @param {Deploy} deploy
 */
export function durationsFor(deploy) {
  return lengthsOn(learnedLengths(), deploy.base);
}

export function isFetching() {
  return Date.now() - Number(shared(Key.FETCHING) ?? 0) < STALLED_AFTER * GH_TIMEOUT_MS;
}

/**
 * Whether the merges are due for a read. They are read sooner while a pipeline runs or one is starting: a merge older
 * than that with no pipeline has none, and waits for the usual read
 * @param {DeployData | null} current
 */
function isDue(current) {
  if (!current) return true;
  const now = Date.now();
  const running = current.deploys.some((deploy) => isStarting(deploy, now) || deploy.job?.run === Run.RUNNING
    || deploy.checks.some((check) => check.run === Run.RUNNING));
  return now - current.fetchedAt >= (running ? FAST_REFRESH_MS : REFRESH_MS);
}

/**
 * The start of the window, as GitHub's search takes it, without milliseconds
 * @param {number} windowMinutes
 */
function windowStart(windowMinutes) {
  return new Date(Date.now() - windowMinutes * MINUTE_MS).toISOString().replace(/\.\d+Z$/, "Z");
}

/**
 * The error to show from both sites' reads. A site whose tool is missing is left out, unless both are missing, which
 * shows GitHub's: a missing tool always names how to install it
 * @param {SiteRead} github
 * @param {SiteRead} gitlab
 */
function errorOf(github, gitlab) {
  const errors = [github, gitlab].filter((site) => site.error && !site.missing).map((site) => site.error);
  if (github.missing && gitlab.missing) errors.push(github.error);
  return errors.length ? errors.join(". ") : null;
}

/**
 * Reads both sites at once. GitLab is left out when the settings turn it off
 * @param {DeploySettings} settings
 * @param {DeployData | null} previous
 */
function readSites(settings, previous) {
  const since = windowStart(settings.windowMinutes);
  const gitlab = settings.gitlab;
  return Promise.all([
    settle(() => readGithub(settings, since), Site.GITHUB, previous),
    gitlab ? settle(() => readGitlab(settings, gitlab, since), Site.GITLAB, previous) : OFF,
  ]);
}

/**
 * Reads the merges again, unless another copy is reading them or they are fresh enough. `force` skips the freshness
 * check. A site whose tool is not installed is left out. A site that fails keeps its last list and names its error
 * @param {DeploySettings} settings
 * @param {boolean} [force]
 */
export async function refresh(settings, force = false) {
  if (isFetching()) return;
  const previous = data();
  if (!force && (!isDue(previous) || window()?.visible === false)) return;
  setShared(Key.FETCHING, Date.now());
  try {
    const [github, gitlab] = await readSites(settings, previous);
    setShared(Key.DATA, { fetchedAt: Date.now(), login: github.login ?? previous?.login ?? null,
      deploys: [...github.deploys, ...gitlab.deploys], error: errorOf(github, gitlab) });
  } finally {
    setShared(Key.FETCHING, 0);
  }
}

/** @return {FixRequest[]} */
function fixes() {
  return /** @type {FixRequest[]} */ (shared(Key.FIXES) ?? []);
}

/**
 * Hands a merge to the button, which does what the request asks. The panel's click and the popups' land here, since
 * Herdr ends a popup's tasks as it closes. `at` tells one request from the next, so it grows even within a millisecond
 * @param {Deploy} deploy
 * @param {string} action one of Ask
 */
function ask(deploy, action) {
  const queue = fixes();
  const at = Math.max(Date.now(), (queue.at(-1)?.at ?? 0) + 1);
  setShared(Key.FIXES, [...queue.slice(1 - FIXES_KEPT), { at, deploy, action }]);
}

/**
 * Asks the button for an agent that fixes the merge's failed pipeline
 * @param {Deploy} deploy
 */
export function askFix(deploy) {
  ask(deploy, Ask.FIX);
}

/**
 * Asks the button to play the merge's deploy job
 * @param {Deploy} deploy
 */
export function askDeploy(deploy) {
  ask(deploy, Ask.DEPLOY);
}

/**
 * The last request's time. A button that starts serves only the requests after it, since the queue outlives a restart
 */
export function lastFixAt() {
  return fixes().at(-1)?.at ?? 0;
}

/** @param {number} at */
export function fixesAfter(at) {
  return fixes().filter((request) => request.at > at);
}

/**
 * Takes a request for this button, so a second deploys button, in another window, does not start a second agent
 * @param {number} at
 */
export function claimFix(at) {
  if (Number(shared(Key.FIX_SERVED) ?? 0) >= at) return false;
  setShared(Key.FIX_SERVED, at);
  return true;
}

/**
 * The merges whose agent is starting, by their page
 * @return {Record<string, string>}
 */
export function work() {
  return /** @type {Record<string, string>} */ (shared(Key.WORK) ?? {});
}

/**
 * @param {string} url
 * @param {string | null} what one of Work, or null when done
 */
export function setWork(url, what) {
  const next = { ...work() };
  if (what) next[url] = what;
  else delete next[url];
  setShared(Key.WORK, next);
}

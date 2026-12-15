import { setShared, shared } from "herdr";
import { DURATION_TTL_MS, MERGED_TTL_MS, OWNERS_TTL_MS } from "./config.js";
import { MissingTool, githubApi, githubGraphql, gitlabApi, gitlabGraphql, orNull } from "./cli.js";
import { median } from "./lib/format.js";
import {
  OWNERS_QUERY, commitsQuery, hasCommitBy, isAssignee, mergesQuery, passedRunsPath, readDeploy, readOwners, runLengths,
  searchNodes, searchesFor,
} from "./lib/github.js";
import {
  GROUPS_QUERY, PIPELINES_PER_QUERY, failedJobsQuery, gitlabMergesQuery, gitlabPipelinesQuery, gitlabWorkflow,
  mergeRequestsPath, playError, playJobMutation, readFailedJobs, readGitlabMerges, readGitlabPipeline, readGroups,
  readLandedCommits,
} from "./lib/gitlab.js";
import { gitlabOrigin } from "./lib/links.js";
import { Run, siteOf } from "./lib/model.js";
import { lengthKey } from "./lib/pipeline.js";

/** What the reads keep between refreshes in Herdr's shared state, so every copy of the mod asks once */
const Key = Object.freeze({
  MINE: "deploys/mine",
  OWNERS: "deploys/owners",
  DURATIONS: "deploys/durations",
  GROUPS: "deploys/gitlab-groups",
  SQUASHES: "deploys/squashes",
});
/** How many of a workflow's last passed runs give its length */
const LEARNED_RUNS = 5;
const NO_GITLAB = Object.freeze({ host: "" });

/**
 * The lengths learned so far, keyed "workflow@branch", with when each was learned
 * @return {Record<string, Learned>}
 */
function lengthCache() {
  return { .../** @type {Record<string, Learned>} */ (shared(Key.DURATIONS) ?? {}) };
}

/**
 * Workflow lengths learned for a branch, as "workflow@branch" to the median of its last passed runs, in ms
 * @return {Record<string, number>}
 */
export function learnedLengths() {
  return Object.fromEntries(Object.entries(lengthCache()).map(([key, entry]) => [key, entry.ms]));
}

/**
 * The accounts to search. They are the settings' owners, else your login and your organizations, asked once a day
 * @param {DeploySettings} settings
 */
async function owners(settings) {
  if (settings.owners.length) return settings.owners;
  const cached = /** @type {{ logins: string[], at: number } | null} */ (shared(Key.OWNERS) ?? null);
  if (cached && Date.now() - cached.at < OWNERS_TTL_MS) return cached.logins;
  const logins = readOwners(await githubGraphql(OWNERS_QUERY));
  setShared(Key.OWNERS, { logins, at: Date.now() });
  return logins;
}

/**
 * What is kept under a key about merged requests, by their page, leaving out what was learned too long ago
 * @template {{ at: number }} T
 * @param {string} key
 * @param {number} now
 * @return {Record<string, T>}
 */
function keptAboutMerges(key, now) {
  const kept = /** @type {Record<string, T>} */ (shared(key) ?? {});
  return Object.fromEntries(Object.entries(kept).filter(([, entry]) => now - entry.at < MERGED_TTL_MS));
}

/**
 * Which merges are yours. Those assigned to you are, and so is a release with a commit of yours. Each release is asked
 * about once, since a merged pull request's commits never change. A failed question is asked again on the next refresh
 * @param {Deploy[]} deploys
 * @param {string} login
 */
async function mine(deploys, login) {
  const now = Date.now();
  /** @type {Record<string, { mine: boolean, at: number }>} */
  const known = keptAboutMerges(Key.MINE, now);
  const unknown = deploys.filter((deploy) => deploy.release && !isAssignee(deploy, login) && !(deploy.url in known));
  if (unknown.length) {
    const answer = await orNull(githubGraphql(commitsQuery(unknown)));
    unknown.forEach((deploy, nth) => {
      if (answer) known[deploy.url] = { mine: hasCommitBy(answer, nth, login), at: now };
    });
    setShared(Key.MINE, known);
  }
  return deploys.filter((deploy) => isAssignee(deploy, login) || (deploy.release && known[deploy.url]?.mine));
}

/**
 * The running workflows whose length on their branch is not known or is stale, by their key
 * @param {Deploy[]} deploys
 * @param {Record<string, Learned>} cached
 * @param {number} now
 */
function lengthsToLearn(deploys, cached, now) {
  /** @type {Map<string, { repository: string, workflow: number | string, branch: string }>} */
  const wanted = new Map();
  for (const deploy of deploys) {
    for (const check of deploy.checks) {
      if (check.run !== Run.RUNNING || !check.workflow) continue;
      const key = lengthKey(check.workflow, deploy.base);
      if (cached[key] && now - cached[key].at < DURATION_TTL_MS) continue;
      wanted.set(key, { repository: deploy.nameWithOwner, workflow: check.workflow, branch: deploy.base });
    }
  }
  return wanted;
}

/**
 * Learns how long the post-merge workflows running now take on their branch. It is the median of their last 5 passed
 * runs. A workflow whose runs cannot be read is learned as 0, so it is not asked about again until the length is stale
 * @param {Deploy[]} deploys
 */
async function learnDurations(deploys) {
  const cached = lengthCache();
  const now = Date.now();
  const wanted = lengthsToLearn(deploys, cached, now);
  if (!wanted.size) return;
  await Promise.all([...wanted].map(async ([key, { repository, workflow, branch }]) => {
    const answer = await orNull(githubApi(passedRunsPath(repository, workflow, branch, LEARNED_RUNS)));
    cached[key] = { ms: answer ? median(runLengths(answer)) ?? 0 : 0, at: now };
  }));
  setShared(Key.DURATIONS, cached);
}

/**
 * Your merges on GitHub since a date, with their post-merge pipelines. A release assigned to you answers two searches,
 * and is listed once
 * @param {DeploySettings} settings
 * @param {string} since
 */
export async function readGithub(settings, since) {
  const accounts = await owners(settings);
  const searches = settings.environments.flatMap((environment) => searchesFor(environment, since, accounts)
    .map((search) => ({ environment, search })));
  const answer = await githubGraphql(mergesQuery(searches.map(({ search }) => search)));
  const login = answer.data.viewer.login;
  const found = searches.flatMap(({ environment }, nth) => searchNodes(answer, nth)
    .map((node) => readDeploy(node, environment)));
  const merged = [...new Map(found.map((deploy) => [deploy.url, deploy])).values()];
  const deploys = await mine(merged, login);
  await learnDurations(deploys);
  return { deploys, login };
}

/**
 * The GitLab groups whose releases to search. They are the settings' own, else your top-level groups, asked once a day
 * @param {GitlabSettings} gitlab
 */
async function gitlabGroups(gitlab) {
  if (gitlab.groups.length) return gitlab.groups;
  const cached = /** @type {{ groups: string[], at: number } | null} */ (shared(Key.GROUPS) ?? null);
  if (cached && Date.now() - cached.at < OWNERS_TTL_MS) return cached.groups;
  const groups = readGroups(await gitlabGraphql(GROUPS_QUERY, gitlab));
  setShared(Key.GROUPS, { groups, at: Date.now() });
  return groups;
}

/**
 * Sets each merge's pipeline and deploy job from GitLab's answers, and learns how long its branch's pipelines take. The
 * merges are asked about a few at a time, so no question passes GitLab's complexity limit
 * @param {Deploy[]} deploys
 * @param {GitlabSettings} gitlab
 */
async function readGitlabPipelines(deploys, gitlab) {
  const batches = [];
  for (let at = 0; at < deploys.length; at += PIPELINES_PER_QUERY) {
    batches.push(deploys.slice(at, at + PIPELINES_PER_QUERY));
  }
  const answers = await Promise.all(batches.map((batch) => gitlabGraphql(gitlabPipelinesQuery(batch), gitlab)));
  const cached = lengthCache();
  batches.forEach((batch, at) => batch.forEach((deploy, nth) => {
    const { checks, job, durationMs } = readGitlabPipeline(answers[at], nth, deploy);
    deploy.checks = checks;
    deploy.job = job;
    if (durationMs) cached[lengthKey(gitlabWorkflow(deploy), deploy.base)] = { ms: durationMs, at: Date.now() };
  }));
  setShared(Key.DURATIONS, cached);
}

/**
 * Sets the commit each squashed merge landed as, which only GitLab's REST API names, with one question per project. A
 * merged request's commit never changes, so each is asked once. A failed question, or a merge request its answer
 * leaves out, such as one past its page, is asked again on the next refresh
 * @param {Deploy[]} deploys the merges with no commit yet
 * @param {GitlabSettings} gitlab
 */
async function landSquashes(deploys, gitlab) {
  const now = Date.now();
  /** @type {Record<string, { sha: string | null, at: number }>} */
  const known = keptAboutMerges(Key.SQUASHES, now);
  const unknown = deploys.filter((deploy) => !(deploy.url in known));
  if (unknown.length) {
    const projects = [...new Set(unknown.map((deploy) => deploy.nameWithOwner))];
    await Promise.all(projects.map(async (project) => {
      const merges = unknown.filter((deploy) => deploy.nameWithOwner === project);
      const path = mergeRequestsPath(project, merges.map((deploy) => deploy.number));
      const landed = readLandedCommits(await orNull(gitlabApi(path, gitlab)));
      for (const deploy of merges) {
        if (landed.has(deploy.number)) known[deploy.url] = { sha: landed.get(deploy.number), at: now };
      }
    }));
    setShared(Key.SQUASHES, known);
  }
  for (const deploy of deploys) deploy.sha = known[deploy.url]?.sha ?? null;
}

/**
 * Your merges on GitLab since a date, with the pipeline each started and how long its branch's pipelines take
 * @param {DeploySettings} settings
 * @param {GitlabSettings} gitlab
 * @param {string} since
 * @return {Promise<{ deploys: Deploy[], login: string | null }>}
 */
export async function readGitlab(settings, gitlab, since) {
  const releases = settings.environments.some((environment) => environment.from);
  const groups = releases ? await gitlabGroups(gitlab) : [];
  const answer = await gitlabGraphql(gitlabMergesQuery(settings.environments, groups, since), gitlab);
  const { deploys } = readGitlabMerges(answer, settings.environments, groups);
  await landSquashes(deploys.filter((deploy) => !deploy.sha), gitlab);
  if (deploys.length) await readGitlabPipelines(deploys, gitlab);
  return { deploys, login: null };
}

/**
 * Reads one site. When the read fails, the site keeps the merges it read last time
 * @param {() => Promise<{ deploys: Deploy[], login: string | null }>} reading
 * @param {string} site
 * @param {DeployData | null} previous
 * @return {Promise<SiteRead>}
 */
export async function settle(reading, site, previous) {
  try {
    return { ...(await reading()), error: null, missing: false };
  } catch (error) {
    return { deploys: (previous?.deploys ?? []).filter((deploy) => siteOf(deploy) === site), login: null,
      error: error instanceof Error ? error.message : String(error), missing: error instanceof MissingTool };
  }
}

/**
 * A merge request's failed pipeline, as its failed jobs by their pages and the pipeline's page. The pipeline stands for
 * its jobs when GitLab names none, or cannot be asked
 * @param {Deploy} deploy
 * @param {DeploySettings} settings
 * @return {Promise<FailedJobs>}
 */
export async function failedGitlabJobs(deploy, settings) {
  const check = deploy.checks.find((one) => one.run === Run.FAILED) ?? deploy.checks[0];
  const pipeline = check?.url ?? `${deploy.url}/pipelines`;
  const jobs = check?.runId
    ? await gitlabGraphql(failedJobsQuery(deploy.nameWithOwner, String(check.runId)), settings.gitlab ?? NO_GITLAB)
      .then((answer) => readFailedJobs(answer, gitlabOrigin(deploy.url)), () => /** @type {string[]} */ ([]))
    : [];
  return { jobs: jobs.length ? jobs : [pipeline], pipelines: [pipeline] };
}

/**
 * Plays a merge request's deploy job. It rejects with GitLab's error when the job does not play
 * @param {DeployJob} job
 * @param {DeploySettings} settings
 */
export async function playDeployJob(job, settings) {
  const error = playError(await gitlabGraphql(playJobMutation(job.id), settings.gitlab ?? NO_GITLAB));
  if (error) throw new Error(error);
}

import { median } from "./format.js";
import { gitlabOrigin } from "./links.js";
import { Run, Site, isRelease } from "./model.js";

/** The merge requests one question answers at most, per environment and per group */
const QUERY_FIRST = 30;
/** How many of a branch's last passed pipelines give its pipelines' length */
const LEARNED_PIPELINES = 5;
const ALIAS = Object.freeze({ ASSIGNED: "a", GROUP: "g", DEPLOY: "d" });
/** A GitLab pipeline stands for every job of a merge, under this name */
const PIPELINE = "pipeline";
/** The prefix of the workflow ids GitLab's pipeline lengths are learned under, so they never mix with GitHub's */
export const GITLAB_WORKFLOW = "gitlab:";

const MERGE_REQUEST_FIELDS = `iid title webUrl mergedAt sourceBranch targetBranch mergeCommitSha diffHeadSha
  author { username } assignees { nodes { username } } project { fullPath path }`;

/**
 * GitLab's pipeline states as runs. A cancelled or skipped pipeline left nothing broken, and one that waits on a manual
 * job is ready. Any other state is still running
 * @type {Lookup<string>}
 */
const PIPELINE_RUNS = Object.freeze({
  SUCCESS: Run.PASSED, SKIPPED: Run.PASSED, CANCELED: Run.PASSED, CANCELING: Run.PASSED, MANUAL: Run.PASSED,
  FAILED: Run.FAILED,
});

/**
 * The merged-into filter of one environment's merge requests since a date, from one source branch when it names one
 * @param {{ branch: string }} environment
 * @param {string} since
 * @param {string} [source]
 */
function mergedInto(environment, since, source) {
  const from = source ? ` sourceBranches: [${JSON.stringify(source)}],` : "";
  return `state: merged,${from} targetBranches: [${JSON.stringify(environment.branch)}],`
    + ` mergedAfter: ${JSON.stringify(since)}`;
}

/**
 * The query for one environment's merge requests assigned to you, from any branch
 * @param {DeployEnvironment} environment
 * @param {number} nth
 * @param {string} since
 */
function assignedQuery(environment, nth, since) {
  return `${ALIAS.ASSIGNED}${nth}: assignedMergeRequests(${mergedInto(environment, since)}, first: ${QUERY_FIRST})`
    + ` { nodes { ${MERGE_REQUEST_FIELDS} } }`;
}

/**
 * The query for a release environment's merges in one group, with who wrote their commits
 * @param {DeployEnvironment} environment
 * @param {number} nth
 * @param {string} group
 * @param {number} at
 * @param {string} since
 */
function groupQuery(environment, nth, group, at, since) {
  return `${ALIAS.GROUP}${nth}_${at}: group(fullPath: ${JSON.stringify(group)}) {`
    + ` mergeRequests(${mergedInto(environment, since, environment.from)}, includeSubgroups: true,`
    + ` first: ${QUERY_FIRST}) {`
    + ` nodes { ${MERGE_REQUEST_FIELDS} commitsWithoutMergeCommits(first: 100) { nodes { author { username } } } } } }`;
}

/**
 * GitLab's query for the merges since a date. Per environment, it asks for the merge requests assigned to you, from
 * any branch. For a release environment, it also asks for every merge from its source branch in your groups, with who
 * wrote their commits
 * @param {DeployEnvironment[]} environments
 * @param {string[]} groups
 * @param {string} since ISO date
 */
export function gitlabMergesQuery(environments, groups, since) {
  const assigned = environments.map((environment, nth) => assignedQuery(environment, nth, since));
  const released = environments.flatMap((environment, nth) => (environment.from
    ? groups.map((group, at) => groupQuery(environment, nth, group, at, since))
    : []));
  return `{ currentUser { username\n${assigned.join("\n")} }\n${released.join("\n")} }`;
}

/**
 * Reads one merged merge request, in a deploy's shape. `mine` says whether you are its assignee or wrote a commit
 * @param {any} node
 * @param {DeployEnvironment} environment
 * @param {string} username
 * @return {Deploy}
 */
export function readMergeRequest(node, environment, username) {
  const fullPath = node.project.fullPath;
  const assignees = (node.assignees?.nodes ?? []).map((/** @type {any} */ assignee) => assignee.username);
  const wanted = username.toLowerCase();
  const committed = (node.commitsWithoutMergeCommits?.nodes ?? [])
    .some((/** @type {any} */ commit) => commit.author?.username?.toLowerCase() === wanted);
  const release = isRelease(environment, node.sourceBranch);
  return {
    url: node.webUrl,
    number: Number(node.iid),
    title: node.title,
    repo: node.project.path,
    owner: fullPath.split("/").slice(0, -1).join("/"),
    nameWithOwner: fullPath,
    base: node.targetBranch,
    head: node.sourceBranch,
    mergedAt: node.mergedAt,
    author: node.author?.username ?? null,
    assignees,
    environment: environment.name,
    release,
    checks: [],
    site: Site.GITLAB,
    sha: node.mergeCommitSha ?? node.diffHeadSha ?? null,
    mine: assignees.some((/** @type {string} */ assignee) => assignee.toLowerCase() === wanted)
      || (release && committed),
  };
}

/**
 * The merge requests the answer holds for one environment, assigned ones first
 * @param {any} answer
 * @param {DeployEnvironment} environment
 * @param {number} nth
 * @param {string[]} groups
 * @return {any[]}
 */
function environmentNodes(answer, environment, nth, groups) {
  const assigned = answer?.data?.currentUser?.[`${ALIAS.ASSIGNED}${nth}`]?.nodes ?? [];
  if (!environment.from) return assigned;
  const released = groups.flatMap((_group, at) => answer?.data?.[`${ALIAS.GROUP}${nth}_${at}`]?.mergeRequests?.nodes
    ?? []);
  return [...assigned, ...released];
}

/**
 * Your merges from GitLab's answer to gitlabMergesQuery, each once
 * @param {any} answer
 * @param {DeployEnvironment[]} environments
 * @param {string[]} groups
 */
export function readGitlabMerges(answer, environments, groups) {
  const username = answer?.data?.currentUser?.username ?? "";
  /** @type {Map<string, Deploy>} */
  const deploys = new Map();
  environments.forEach((environment, nth) => {
    for (const node of environmentNodes(answer, environment, nth, groups)) {
      if (!node?.webUrl || deploys.has(node.webUrl)) continue;
      const deploy = readMergeRequest(node, environment, username);
      if (deploy.mine) deploys.set(deploy.url, deploy);
    }
  });
  return { username, deploys: [...deploys.values()] };
}

/**
 * The query for your top-level groups, which releases are searched in when the settings name none
 */
export const GROUPS_QUERY = "{ currentUser { groups(first: 100) { nodes { fullPath } } } }";

/**
 * Your top-level groups from the answer to GROUPS_QUERY
 * @param {any} answer
 * @return {string[]}
 */
export function readGroups(answer) {
  return (answer.data?.currentUser?.groups?.nodes ?? []).map((/** @type {any} */ group) => group.fullPath)
    .filter((/** @type {string} */ path) => !path.includes("/"));
}

/**
 * GitLab's query for the pipeline each merge started on its branch, and the length of the branch's last passed ones
 * @param {Deploy[]} deploys
 */
export function gitlabPipelinesQuery(deploys) {
  const parts = deploys.map((deploy, nth) => `${ALIAS.DEPLOY}${nth}:`
    + ` project(fullPath: ${JSON.stringify(deploy.nameWithOwner)}) {`
    + (deploy.sha ? ` pipeline(sha: ${JSON.stringify(deploy.sha)}) { id status path startedAt createdAt }` : "")
    + ` recent: pipelines(ref: ${JSON.stringify(deploy.base)}, status: SUCCESS, first: ${LEARNED_PIPELINES})`
    + " { nodes { duration } } }");
  return `{ ${parts.join("\n")} }`;
}

/**
 * The id a merge's pipeline lengths are learned under
 * @param {Deploy} deploy
 */
export function gitlabWorkflow(deploy) {
  return `${GITLAB_WORKFLOW}${deploy.nameWithOwner}`;
}

/**
 * A merge's post-merge pipeline as checks, and how long its branch's passed pipelines take, in ms. The length is null
 * when it is not known
 * @param {any} answer
 * @param {number} nth
 * @param {Deploy} deploy
 * @return {{ checks: DeployCheck[], durationMs: number | null }}
 */
export function readGitlabPipeline(answer, nth, deploy) {
  const project = answer?.data?.[`${ALIAS.DEPLOY}${nth}`];
  const run = project?.pipeline;
  const url = run?.path ? `${gitlabOrigin(deploy.url)}${run.path}` : null;
  const checks = run ? [{ name: PIPELINE, run: PIPELINE_RUNS[run.status] ?? Run.RUNNING, url, detailsUrl: url,
    startedAt: run.startedAt ?? run.createdAt ?? null, workflow: gitlabWorkflow(deploy), runId: run.id ?? null }] : [];
  const seconds = median((project?.recent?.nodes ?? []).map((/** @type {any} */ passed) => passed.duration));
  return { checks, durationMs: seconds ? seconds * 1000 : null };
}

/**
 * Asks GitLab for a pipeline's failed jobs
 * @param {string} fullPath the project's path, such as "group/app"
 * @param {string} id the pipeline's global id, such as "gid://gitlab/Ci::Pipeline/12"
 */
export function failedJobsQuery(fullPath, id) {
  return `{ project(fullPath: ${JSON.stringify(fullPath)}) { pipeline(id: ${JSON.stringify(id)}) {`
    + " jobs(statuses: [FAILED]) { nodes { name webPath allowFailure } } } } }";
}

/**
 * The failed jobs' pages from the answer to `failedJobsQuery`, without the jobs allowed to fail
 * @param {any} answer
 * @param {string} origin such as "https://gitlab.com"
 * @return {string[]}
 */
export function readFailedJobs(answer, origin) {
  return (answer?.data?.project?.pipeline?.jobs?.nodes ?? [])
    .filter((/** @type {any} */ job) => !job.allowFailure)
    .map((/** @type {any} */ job) => (job.webPath ? `${origin}${job.webPath}` : job.name));
}

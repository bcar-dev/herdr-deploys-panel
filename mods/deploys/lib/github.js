import { Run, Site, isRelease } from "./model.js";

/** The pull requests one search answers at most, per environment */
const SEARCH_FIRST = 30;
const ALIAS = Object.freeze({ ENVIRONMENT: "e", COMMITS: "c" });
const STATUS_CONTEXT = "StatusContext";
const COMPLETED = "COMPLETED";
const SUCCESS = "SUCCESS";
const CHECK_NAME = "check";
/** The search qualifier for the pull requests assigned to you */
const ASSIGNED_TO_YOU = "assignee:@me";

const PULL_FIELDS = `number title url mergedAt baseRefName headRefName
  repository { name nameWithOwner }
  author { login }
  assignees(first: 20) { nodes { login } }
  mergeCommit { oid statusCheckRollup { state contexts(first: 50) { nodes {
    __typename
    ... on CheckRun { name status conclusion startedAt detailsUrl
      checkSuite { workflowRun { databaseId url workflow { databaseId name } } } }
    ... on StatusContext { context state targetUrl createdAt }
  } } } }`;

/** The check conclusions that leave nothing broken. A cancelled run is one */
const PASSED = /** @type {readonly string[]} */ (Object.freeze([
  "SUCCESS", "NEUTRAL", "SKIPPED", "STALE", "CANCELLED",
]));
/** The check conclusions and status states that say the pipeline failed */
const FAILED = /** @type {readonly string[]} */ (Object.freeze([
  "FAILURE", "TIMED_OUT", "STARTUP_FAILURE", "ACTION_REQUIRED", "ERROR",
]));

/**
 * The searches for one environment's merges since a date: those assigned to you, from any branch, and for an
 * environment that takes releases, every release from its source branch, which is yours when it carries your commit.
 * Each `user:` qualifier adds an account to the search, and an organization's name works there too
 * @param {{ branch: string, from?: string }} environment
 * @param {string} since ISO date
 * @param {string[]} owners accounts whose repositories to search
 */
export function searchesFor(environment, since, owners) {
  const scope = owners.map((owner) => ` user:${owner}`).join("");
  const search = (/** @type {string} */ filter) => `is:pr is:merged base:${environment.branch} ${filter}`
    + ` merged:>=${since}${scope}`;
  const assigned = search(ASSIGNED_TO_YOU);
  return environment.from ? [assigned, search(`head:${environment.from}`)] : [assigned];
}

/**
 * One GraphQL query with an alias per environment
 * @param {string[]} searches
 */
export function mergesQuery(searches) {
  const parts = searches.map((search, nth) => `${ALIAS.ENVIRONMENT}${nth}: search(query: ${JSON.stringify(search)},`
    + ` type: ISSUE, first: ${SEARCH_FIRST}) { nodes { ... on PullRequest { ${PULL_FIELDS} } } }`);
  return `{ viewer { login } ${parts.join("\n")} }`;
}

/**
 * The search answer's merged pull requests for one environment
 * @param {any} answer
 * @param {number} nth the environment's place in the query
 * @return {any[]}
 */
export function searchNodes(answer, nth) {
  return (answer.data[`${ALIAS.ENVIRONMENT}${nth}`]?.nodes ?? []).filter((/** @type {any} */ node) => node?.url);
}

/**
 * The query that asks who wrote the commits of pull requests nobody assigned to you
 * @param {{ owner: string, repo: string, number: number }[]} pulls
 */
export function commitsQuery(pulls) {
  const authors = "nodes { commit { authors(first: 5) { nodes { user { login } } } } }";
  const parts = pulls.map((pull, nth) => `${ALIAS.COMMITS}${nth}: repository(owner: ${JSON.stringify(pull.owner)},`
    + ` name: ${JSON.stringify(pull.repo)}) { pullRequest(number: ${pull.number}) {`
    + ` first: commits(first: 100) { ${authors} } last: commits(last: 100) { ${authors} } } }`);
  return `{ ${parts.join("\n")} }`;
}

/**
 * Whether you wrote one of the pull request's commits, from the answer to commitsQuery
 * @param {any} answer
 * @param {number} nth
 * @param {string} login
 */
export function hasCommitBy(answer, nth, login) {
  const pull = answer?.data?.[`${ALIAS.COMMITS}${nth}`]?.pullRequest;
  const commits = [...(pull?.first?.nodes ?? []), ...(pull?.last?.nodes ?? [])];
  const wanted = login.toLowerCase();
  return commits.some((node) => (node.commit?.authors?.nodes ?? [])
    .some((/** @type {any} */ author) => author.user?.login?.toLowerCase() === wanted));
}

/**
 * A check's run. A status context has a state, and a check run a status and then a conclusion
 * @param {any} context
 */
function contextRun(context) {
  if (context.__typename === STATUS_CONTEXT) {
    if (context.state === SUCCESS) return Run.PASSED;
    return FAILED.includes(context.state) ? Run.FAILED : Run.RUNNING;
  }
  if (context.status !== COMPLETED) return Run.RUNNING;
  if (FAILED.includes(context.conclusion)) return Run.FAILED;
  return PASSED.includes(context.conclusion) ? Run.PASSED : Run.RUNNING;
}

/**
 * @param {any} context
 * @return {DeployCheck}
 */
function readCheck(context) {
  const workflowRun = context.checkSuite?.workflowRun;
  return {
    name: context.name ?? context.context ?? CHECK_NAME,
    run: contextRun(context),
    url: workflowRun?.url ?? context.detailsUrl ?? context.targetUrl ?? null,
    detailsUrl: context.detailsUrl ?? context.targetUrl ?? null,
    startedAt: context.startedAt ?? context.createdAt ?? null,
    workflow: workflowRun?.workflow?.databaseId ?? null,
    runId: workflowRun?.databaseId ?? null,
  };
}

/**
 * Reads one merged pull request from a search answer
 * @param {any} node
 * @param {DeployEnvironment} environment
 * @return {Deploy}
 */
export function readDeploy(node, environment) {
  const contexts = node.mergeCommit?.statusCheckRollup?.contexts?.nodes ?? [];
  const [owner] = node.repository.nameWithOwner.split("/");
  return {
    url: node.url,
    number: node.number,
    title: node.title,
    repo: node.repository.name,
    owner,
    nameWithOwner: node.repository.nameWithOwner,
    base: node.baseRefName,
    head: node.headRefName,
    mergedAt: node.mergedAt,
    author: node.author?.login ?? null,
    assignees: (node.assignees?.nodes ?? []).map((/** @type {any} */ assignee) => assignee.login),
    environment: environment.name,
    release: isRelease(environment, node.headRefName),
    checks: contexts.map(readCheck),
    site: Site.GITHUB,
  };
}

/**
 * Whether you are the merge's assignee. A release, which is a merge from another deployed branch, is yours too when
 * one of its commits is, and that takes a second question to GitHub
 * @param {Deploy} deploy
 * @param {string} login
 */
export function isAssignee(deploy, login) {
  const wanted = login.toLowerCase();
  return deploy.assignees.some((assignee) => assignee.toLowerCase() === wanted);
}

/**
 * The query for your login and your organizations' logins
 */
export const OWNERS_QUERY = "{ viewer { login organizations(first: 50) { nodes { login } } } }";

/**
 * Your login and your organizations', from the answer to OWNERS_QUERY
 * @param {any} answer
 * @return {string[]}
 */
export function readOwners(answer) {
  const viewer = answer.data.viewer;
  return [viewer.login, ...viewer.organizations.nodes.map((/** @type {any} */ org) => org.login)];
}

/**
 * The API path for a workflow's last passed runs on a branch
 * @param {string} repository "owner/name"
 * @param {number | string} workflow
 * @param {string} branch
 * @param {number} count
 */
export function passedRunsPath(repository, workflow, branch, count) {
  return `repos/${repository}/actions/workflows/${workflow}/runs?status=success&per_page=${count}`
    + `&branch=${encodeURIComponent(branch)}`;
}

/**
 * How long each passed run took, in ms, from the answer for passedRunsPath
 * @param {any} answer
 * @return {number[]}
 */
export function runLengths(answer) {
  return (answer.workflow_runs ?? []).map((/** @type {any} */ run) => Date.parse(run.updated_at)
    - Date.parse(run.run_started_at ?? run.created_at));
}

/**
 * A failed pipeline on GitHub. Each failed check is a job, by its page or by its name when it has none, and its
 * workflow run is the pipeline
 * @param {Deploy} deploy
 * @return {FailedJobs}
 */
export function failedGithubJobs(deploy) {
  const failed = deploy.checks.filter((check) => check.run === Run.FAILED);
  const runs = failed.map((check) => check.url ?? check.detailsUrl ?? deploy.url);
  return { jobs: failed.map((check) => check.detailsUrl ?? check.name), pipelines: [...new Set(runs)] };
}

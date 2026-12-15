import { Run, Site } from "../../mods/deploys/lib/model.js";

/** The moment the tests read the merges at */
export const NOW = Date.parse("2026-12-11T12:00:00Z");
export const MINUTE = 60_000;
export const PULL_URL = "https://github.com/example/storefront/pull/118";
export const RUN_URL = "https://github.com/example/storefront/actions/runs/9";
export const MERGE_URL = "https://gitlab.com/example/rewards/-/merge_requests/540";
export const PIPELINE_URL = "https://gitlab.com/example/rewards/-/pipelines/77";
export const PIPELINE_ID = "gid://gitlab/Ci::Pipeline/77";
/** The GitHub workflow the merges' checks run in */
export const WORKFLOW = 7;
export const STAGING = Object.freeze({ branch: "dev", name: "staging" });
export const PRODUCTION = Object.freeze({ branch: "main", name: "production", from: "dev" });

/**
 * A moment some minutes before the tests' now, as GitHub and GitLab write it
 * @param {number} minutes
 * @param {number} [now]
 */
export function ago(minutes, now = NOW) {
  return new Date(now - minutes * MINUTE).toISOString();
}

/**
 * A post-merge check, passed unless overridden
 * @param {Partial<DeployCheck>} [overrides]
 * @return {DeployCheck}
 */
export function check(overrides = {}) {
  return { name: "deploy", run: Run.PASSED, url: RUN_URL, detailsUrl: `${RUN_URL}/job/31`, startedAt: ago(5),
    workflow: WORKFLOW, runId: 9, ...overrides };
}

/**
 * A pull request merged into dev ten minutes ago, assigned to you, its pipeline passed unless overridden
 * @param {Partial<Deploy>} [overrides]
 * @return {Deploy}
 */
export function githubDeploy(overrides = {}) {
  return {
    url: PULL_URL, number: 118, title: "Retry the payment webhooks", repo: "storefront", owner: "example",
    nameWithOwner: "example/storefront", base: "dev", head: "feature-retry", mergedAt: ago(10), author: "ana",
    assignees: ["ana"], environment: "staging", release: false, site: Site.GITHUB, checks: [check()],
    ...overrides,
  };
}

/**
 * A merge request merged into dev ten minutes ago, assigned to you, its pipeline failed unless overridden
 * @param {Partial<Deploy>} [overrides]
 * @return {Deploy}
 */
export function gitlabDeploy(overrides = {}) {
  return {
    url: MERGE_URL, number: 540, title: "List a group's members", repo: "rewards", owner: "example",
    nameWithOwner: "example/rewards", base: "dev", head: "back-540", mergedAt: ago(10), author: "sofia",
    assignees: ["sofia"], environment: "staging", release: false, site: Site.GITLAB, sha: "abc123", mine: true,
    checks: [check({ name: "pipeline", run: Run.FAILED, url: PIPELINE_URL, detailsUrl: PIPELINE_URL,
      workflow: "gitlab:example/rewards", runId: PIPELINE_ID })],
    ...overrides,
  };
}

/**
 * A check run on a merge commit, as GitHub's search answers it
 * @param {string} status
 * @param {string | null} conclusion
 * @param {Record<string, unknown>} [overrides]
 */
export function checkRunNode(status, conclusion, overrides = {}) {
  return { __typename: "CheckRun", name: "deploy", status, conclusion, startedAt: ago(5),
    detailsUrl: `${RUN_URL}/job/31`,
    checkSuite: { workflowRun: { databaseId: 9, url: RUN_URL, workflow: { databaseId: WORKFLOW, name: "Deploy" } } },
    ...overrides };
}

/**
 * A commit status on a merge commit, as GitHub's search answers it
 * @param {string} state
 * @param {Record<string, unknown>} [overrides]
 */
export function statusNode(state, overrides = {}) {
  return { __typename: "StatusContext", context: "ci/deploy", state, targetUrl: "https://ci.example.com/build/4",
    createdAt: ago(6), ...overrides };
}

/**
 * A pull request merged into dev, as GitHub's search answers it, with these checks on its merge commit
 * @param {Record<string, unknown>} [overrides]
 * @param {Record<string, unknown>[]} [contexts]
 */
export function pullNode(overrides = {}, contexts = []) {
  return {
    number: 118, title: "Retry the payment webhooks", url: PULL_URL, mergedAt: ago(10), baseRefName: "dev",
    headRefName: "feature-retry", repository: { name: "storefront", nameWithOwner: "example/storefront" },
    author: { login: "ana" }, assignees: { nodes: [{ login: "ana" }] },
    mergeCommit: { oid: "abc123", statusCheckRollup: { state: "SUCCESS", contexts: { nodes: contexts } } },
    ...overrides,
  };
}

/**
 * A merge request merged into dev, as GitLab answers it
 * @param {Record<string, unknown>} [overrides]
 */
export function mergeRequestNode(overrides = {}) {
  return {
    iid: "540", title: "List a group's members", webUrl: MERGE_URL, mergedAt: ago(10), sourceBranch: "back-540",
    targetBranch: "dev", mergeCommitSha: "abc123", diffHeadSha: "def456", author: { username: "sofia" },
    assignees: { nodes: [{ username: "sofia" }] }, project: { fullPath: "example/rewards", path: "rewards" },
    ...overrides,
  };
}

/**
 * GitHub's answer to the merges' searches, in the order of the settings: per environment, the pull requests assigned
 * to you, then for production the releases from dev
 * @param {Record<string, unknown>[][]} environments
 * @param {string} [login]
 */
export function searchAnswer(environments, login = "ana") {
  const searches = Object.fromEntries(environments.map((nodes, nth) => [`e${nth}`, { nodes }]));
  return { data: { viewer: { login }, ...searches } };
}

/**
 * GitLab's answer to the merges' question, with your assigned merge requests per environment and a group's releases
 * @param {Record<string, unknown>[][]} assigned
 * @param {Record<string, unknown>[]} [released] in the first group, into production
 * @param {string} [username]
 */
export function gitlabMergesAnswer(assigned, released = [], username = "sofia") {
  const nodes = Object.fromEntries(assigned.map((list, nth) => [`a${nth}`, { nodes: list }]));
  return { data: { currentUser: { username, ...nodes }, g1_0: { mergeRequests: { nodes: released } } } };
}

/**
 * GitLab's answer to the pipelines' question for the first merge
 * @param {Record<string, unknown> | null} run the pipeline its push to its branch started
 * @param {number[]} [durations] the branch's last passed pipelines, in seconds
 */
export function pipelinesAnswer(run, durations = []) {
  return { data: { d0: { branch: { nodes: run ? [run] : [] },
    recent: { nodes: durations.map((duration) => ({ duration })) } } } };
}

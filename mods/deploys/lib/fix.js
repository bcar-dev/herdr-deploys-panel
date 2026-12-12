import { Run, Site, siteOf } from "./model.js";

const FIX_PREFIX = "fix/";
const WORKTREE = "worktree ";
const BRANCH = "branch ";
const HEADS = /^refs\/heads\//;
/** The folder name for a branch whose name leaves nothing a file system takes */
const FALLBACK_FOLDER = "branch";
/** The placeholders the agent's first message takes, each between braces */
const PLACEHOLDERS = /\{(job|pipeline|branch|base|request|url|number|repo|title)\}/g;
/**
 * What a merge is called on each site, for the agent's first message
 * @type {Lookup<string>}
 */
const REQUEST_NAMES = Object.freeze({ [Site.GITHUB]: "pull request", [Site.GITLAB]: "merge request" });

/**
 * The branch a fix starts from and goes back to. For a release, it is the branch the release came from, which is dev
 * for production. Otherwise it is the branch the merge went into, as for a merge straight into main
 * @param {DeploySettings} settings
 * @param {Deploy} deploy
 */
export function fixBase(settings, deploy) {
  if (!deploy.release) return deploy.base;
  return settings.environments.find((environment) => environment.branch === deploy.base)?.from ?? deploy.base;
}

/**
 * The new branch the fix goes on, named after the pipeline that failed, such as "fix/dev-pipeline-123"
 * @param {Deploy} deploy
 */
export function fixBranch(deploy) {
  const run = String(deploy.checks.find((check) => check.run === Run.FAILED)?.runId ?? "").match(/\d+$/)?.[0];
  return `${FIX_PREFIX}${slug(deploy.base)}-pipeline-${run ?? deploy.number}`;
}

/**
 * The agent's first message, from the button's template
 * @param {string} template with {job}, {pipeline}, {branch}, {base}, {request}, {url}, {number}, {repo} and {title}
 * @param {Deploy} deploy
 * @param {FailedJobs} failed
 * @param {string} branch the new branch
 * @param {string} base the branch it starts from
 */
export function pipelinePrompt(template, deploy, failed, branch, base) {
  /** @type {Record<string, string>} */
  const values = {
    job: failed.jobs.join(", "), pipeline: failed.pipelines.join(", "), branch, base,
    request: REQUEST_NAMES[siteOf(deploy)], url: deploy.url, number: String(deploy.number), repo: deploy.nameWithOwner,
    title: deploy.title,
  };
  return template.replace(PLACEHOLDERS, (_match, key) => values[key]);
}

/**
 * A branch as a folder's name, which git and the file system both take
 * @param {string} branch
 */
export function slug(branch) {
  const name = branch.normalize("NFC").replace(/[^\p{L}\p{M}\p{N}._-]+/gu, "-").replace(/^-+|-+$/g, "");
  return name === "" || name === "." || name === ".." ? FALLBACK_FOLDER : name;
}

/**
 * The worktrees `git worktree list --porcelain` lists, with their branch
 * @param {string} porcelain
 * @return {{ path: string, branch: string | null }[]}
 */
export function worktrees(porcelain) {
  return porcelain.split(/\n\n+/).flatMap((block) => {
    const lines = block.split("\n");
    const path = lines.find((line) => line.startsWith(WORKTREE))?.slice(WORKTREE.length);
    const branch = lines.find((line) => line.startsWith(BRANCH))?.slice(BRANCH.length).replace(HEADS, "") ?? null;
    return path ? [{ path, branch }] : [];
  });
}

/**
 * A post-merge pipeline's state, and a check's. Merged is a pipeline that ended well while its deploy job has not run
 */
export const Run = Object.freeze({
  RUNNING: "running", FAILED: "failed", PASSED: "passed", PENDING: "pending", NONE: "none", MERGED: "merged",
});

/** The runs that are still under way, so the top-bar flame pulses and the list reads again sooner */
export const UNDER_WAY = /** @type {readonly string[]} */ (Object.freeze([Run.RUNNING, Run.PENDING]));

export const Site = Object.freeze({ GITHUB: "github", GITLAB: "gitlab" });

/** What the mod is doing for a merge, shown on its row in place of the pipeline */
export const Work = Object.freeze({ STARTING: "starting" });

/** What a request asks the button for: an agent on a failed pipeline, or a play of the merge's deploy job */
export const Ask = Object.freeze({ FIX: "fix", DEPLOY: "deploy" });

/** The environments by default. Each is a branch, the name its Datadog `env` tag carries, and the only head it takes */
export const DEFAULT_ENVIRONMENTS = Object.freeze([
  Object.freeze({ branch: "dev", name: "staging" }),
  Object.freeze({ branch: "main", name: "production", from: "dev" }),
]);

/**
 * Whether a merge into an environment is one of its releases: it came from the branch the environment takes releases
 * from. A merge from another branch, such as a hotfix or a repository with no dev branch, is a plain merge
 * @param {{ from?: string }} environment
 * @param {string} head the branch the merge came from
 */
export function isRelease(environment, head) {
  return Boolean(environment.from) && head === environment.from;
}

/**
 * The site a deploy came from. A deploy read before GitLab was supported has no site, and is GitHub's
 * @param {Deploy} deploy
 */
export function siteOf(deploy) {
  return deploy.site ?? Site.GITHUB;
}

/**
 * Whether an environment is the end of the line, which is production by default. It takes merges from another
 * deployed branch
 * @param {DeploySettings} settings
 * @param {string} name
 */
export function isFinal(settings, name) {
  return Boolean(settings.environments.find((environment) => environment.name === name)?.from);
}

/**
 * The deploys of each environment that has any, production first, then the others in the settings' order. An
 * environment the settings no longer name comes last. Each keeps the order its deploys came in
 * @param {DeploySettings} settings
 * @param {Deploy[]} deploys
 * @return {DeployGroup[]}
 */
export function byEnvironment(settings, deploys) {
  const named = settings.environments.map((environment) => environment.name);
  const names = [...new Set([...named, ...deploys.map((deploy) => deploy.environment)])];
  return names
    .map((name) => ({ name, final: isFinal(settings, name),
      deploys: deploys.filter((deploy) => deploy.environment === name) }))
    .filter((group) => group.deploys.length)
    .sort((a, b) => Number(b.final) - Number(a.final));
}

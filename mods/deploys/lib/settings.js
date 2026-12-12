import { DEFAULT_ENVIRONMENTS } from "./model.js";

/**
 * The agent's first message by default, which lib/fix.js fills in. The agent works on a new branch
 */
export const DEFAULT_PIPELINE_PROMPT = "Job {job} on pipeline {pipeline} is failing, investigate and fix on branch"
  + " {branch}. It failed after {url} merged. {branch} starts from {base}: push it and open a {request} into {base}";

export const DEFAULTS = Object.freeze({
  WINDOW_MINUTES: 60,
  DATADOG_SITE: "app.datadoghq.com",
});

/** @param {unknown} value */
function isText(value) {
  return typeof value === "string";
}

/** @param {unknown} value */
function strings(value) {
  return Array.isArray(value) ? value.filter(isText) : [];
}

/**
 * The environments the props name, each with a branch and a name. The defaults when they name none
 * @param {unknown} value
 * @return {DeployEnvironment[]}
 */
function readEnvironments(value) {
  const named = Array.isArray(value)
    ? value.filter((environment) => isText(environment?.branch) && isText(environment?.name))
      .map((environment) => ({ branch: environment.branch, name: environment.name,
        ...(isText(environment.from) ? { from: environment.from } : {}) }))
    : [];
  return named.length ? named : DEFAULT_ENVIRONMENTS.map((environment) => ({ ...environment }));
}

/**
 * GitLab's settings. Null when the props say `gitlab: false`, which leaves GitLab out
 * @param {any} gitlab
 * @return {GitlabSettings | null}
 */
function readGitlab(gitlab) {
  if (gitlab === false) return null;
  return { host: isText(gitlab?.host) ? gitlab.host.trim() : "", groups: strings(gitlab?.groups) };
}

/**
 * The agent the props name. It is a key from Herdr's agents as text, or a command as a list
 * @param {unknown} agent
 */
function readAgent(agent) {
  return isText(agent) ? /** @type {string} */ (agent).trim() : strings(agent);
}

/**
 * Reads the settings from the button block's props, with defaults
 * @param {Record<string, any>} props
 * @return {DeploySettings}
 */
export function readSettings(props) {
  const minutes = Number(props?.window_minutes);
  const datadog = props?.datadog ?? {};
  const prompt = props?.pipeline_prompt;
  return {
    windowMinutes: minutes > 0 ? minutes : DEFAULTS.WINDOW_MINUTES,
    environments: readEnvironments(props?.environments),
    owners: strings(props?.owners),
    site: isText(datadog.site) && datadog.site ? datadog.site : DEFAULTS.DATADOG_SITE,
    services: typeof datadog.services === "object" && datadog.services ? datadog.services : {},
    gitlab: readGitlab(props?.gitlab ?? {}),
    agent: readAgent(props?.agent),
    repos: strings(props?.repos),
    pipelinePrompt: isText(prompt) && prompt.trim() ? prompt : DEFAULT_PIPELINE_PROMPT,
  };
}

/**
 * The first node of the layout that `matches` accepts, searched depth first
 * @param {LayoutNode | null | undefined} node
 * @param {(node: LayoutNode) => boolean} matches
 * @return {LayoutNode | null}
 */
export function findNode(node, matches) {
  if (!node) return null;
  if (matches(node)) return node;
  for (const child of node.children ?? []) {
    const found = findNode(child, matches);
    if (found) return found;
  }
  return null;
}

import { exec } from "herdr";
import { GH_TIMEOUT_MS } from "./config.js";
import { fill } from "./lib/format.js";

export const Tool = Object.freeze({ GH: "gh", GLAB: "glab" });

/** @type {Lookup<string>} */
const INSTALL_HINTS = Object.freeze({
  [Tool.GH]: "Install the GitHub CLI (gh), then run gh auth login",
  [Tool.GLAB]: "Install the GitLab CLI (glab), then run glab auth login",
});

/** What a failed command's error says when it printed nothing */
const ENDED_WITH = "{tool} ended with code {code}";

/** A site's command line tool is not installed */
export class MissingTool extends Error {}

/**
 * The first line a failed command printed, without glab's prefix
 * @param {string} tool
 * @param {ExecResult} result
 */
function firstLine(tool, result) {
  const said = result.stderr.trim().split("\n")[0]?.replace(/^glab:\s*/, "");
  return said || fill(ENDED_WITH, { tool, code: String(result.code) });
}

/**
 * Runs `gh` or `glab` and reads its JSON answer. It rejects with the first line the tool printed
 * @param {string} tool one of Tool
 * @param {string[]} args
 * @return {Promise<any>}
 */
export async function cli(tool, args) {
  /** @type {ExecResult} */
  let result;
  try {
    result = await exec(tool, args, { timeout: GH_TIMEOUT_MS });
  } catch {
    throw new MissingTool(INSTALL_HINTS[tool]);
  }
  if (result.code !== 0) throw new Error(firstLine(tool, result));
  const answer = JSON.parse(result.stdout);
  if (answer?.errors?.length && !answer.data) throw new Error(answer.errors[0].message);
  return answer;
}

/**
 * The answer, or null when the question failed
 * @param {Promise<any>} asking
 * @return {Promise<any>}
 */
export function orNull(asking) {
  return asking.catch(() => /** @type {any} */ (null));
}

/** @param {string} path a GitHub API path */
export function githubApi(path) {
  return cli(Tool.GH, ["api", path]);
}

/** @param {string} query */
export function githubGraphql(query) {
  return cli(Tool.GH, ["api", "graphql", "-f", `query=${query}`]);
}

/**
 * @param {string} query
 * @param {{ host: string }} gitlab
 */
export function gitlabGraphql(query, gitlab) {
  return gitlabApi("graphql", gitlab, ["-f", `query=${query}`]);
}

/**
 * @param {string} path a GitLab API path, or "graphql"
 * @param {{ host: string }} gitlab
 * @param {string[]} [args]
 */
export function gitlabApi(path, gitlab, args = []) {
  const host = gitlab.host ? ["--hostname", gitlab.host] : [];
  return cli(Tool.GLAB, ["api", path, ...host, ...args]);
}

import { appHome, exec, home, panes, readTextFile, spaces } from "herdr";
import { CLONE_TIMEOUT_MS, GH_TIMEOUT_MS } from "./config.js";
import { Tool } from "./cli.js";
import { slug, worktrees } from "./lib/fix.js";
import { fill } from "./lib/format.js";
import { hostOf, projectUrl, remotePath } from "./lib/links.js";
import { Site, siteOf } from "./lib/model.js";

const DEFAULT_WORKTREES = "~/.herdr/worktrees";
const GITLAB_HOST = "gitlab.com";
const ORIGIN = "origin";
const HOME = /^~(?=\/|$)/;
/** Why a checkout failed, when the command printed nothing */
const Failure = Object.freeze({
  CLONE: "{tool} repo clone failed",
  SWITCH: "git switch failed",
  FETCH: "git fetch failed",
  WORKTREE: "git worktree add failed",
  BAD_BRANCH: "\"{branch}\" is not a branch name git accepts",
});

/**
 * Runs a command and returns its result. Null when the command cannot start
 * @param {string} command
 * @param {string[]} args
 * @param {number} [timeout]
 * @return {Promise<ExecResult | null>}
 */
async function attempt(command, args, timeout = GH_TIMEOUT_MS) {
  try {
    return await exec(command, args, { timeout });
  } catch {
    return null;
  }
}

/**
 * Runs git in a folder
 * @param {string} folder
 * @param {string[]} args
 * @param {number} [timeout]
 */
function git(folder, args, timeout = GH_TIMEOUT_MS) {
  return exec("git", ["-C", folder, ...args], { timeout });
}

/**
 * What git printed, trimmed. Null when git failed or cannot start
 * @param {string} folder
 * @param {string[]} args
 */
async function gitOutput(folder, args) {
  const result = await attempt("git", ["-C", folder, ...args]);
  return result?.code === 0 ? result.stdout.trim() : null;
}

/**
 * A bare repository committed among another's files is refused, since git would run the commands its config names
 * @param {string} folder
 */
function topOf(folder) {
  return gitOutput(folder, ["-c", "safe.bareRepository=explicit", "rev-parse", "--show-toplevel"]);
}

/**
 * @param {string} folder
 * @param {string} wanted
 * @param {string} host
 */
async function isCloneOf(folder, wanted, host) {
  return remotePath(await gitOutput(folder, ["remote", "get-url", ORIGIN]) ?? "", host) === wanted;
}

/**
 * The error a failed command gives, from the last line it printed
 * @param {ExecResult} result
 * @param {string} what what to say when it printed nothing
 */
function failure(result, what) {
  return new Error((result.stderr || result.stdout).trim().split("\n").pop() || what);
}

/** @param {string} path */
function expandHome(path) {
  return path.replace(HOME, home());
}

/**
 * Where Herdr makes worktrees. It is settings.json's worktrees.directory, else ~/.herdr/worktrees. An unreadable
 * settings file leaves the default
 */
async function worktreesFolder() {
  let directory = DEFAULT_WORKTREES;
  try {
    const settings = JSON.parse((await readTextFile(`${appHome()}/settings.json`)) ?? "{}");
    if (typeof settings.worktrees?.directory === "string") directory = settings.worktrees.directory;
  } catch {
    directory = DEFAULT_WORKTREES;
  }
  return expandHome(directory).replace(/\/+$/, "");
}

/**
 * The folders inside a folder
 * @param {string} parent
 */
async function subFolders(parent) {
  const path = expandHome(parent);
  const listed = await attempt("ls", ["-1", path]);
  return listed?.code === 0 ? listed.stdout.split("\n").filter(Boolean).map((name) => `${path}/${name}`) : [];
}

/**
 * Folders to look in for a clone of the repository. They are every space's folder and every terminal's on this
 * computer, and the folders inside the folders the settings' `repos` names
 * @param {string[]} parents
 */
async function candidateFolders(parents) {
  const folders = new Set();
  for (const pane of panes()) if (pane.cwd) folders.add(pane.cwd);
  for (const space of spaces()) if (space.folder && !space.machine) folders.add(space.folder);
  for (const parent of parents) for (const folder of await subFolders(parent)) folders.add(folder);
  return [...folders];
}

/**
 * The repositories the candidate folders are in, by their top folder
 * @param {string[]} parents
 */
async function repositoryRoots(parents) {
  const roots = new Set();
  for (const folder of await candidateFolders(parents)) {
    const top = await topOf(folder);
    if (top) roots.add(top);
  }
  return [...roots];
}

/**
 * Each submodule is asked for its own remote, since the URL in .gitmodules is whatever the repository's authors wrote
 * @param {string} root
 * @param {string} wanted
 * @param {string} host
 */
async function submoduleOf(root, wanted, host) {
  const modules = await gitOutput(root, ["config", "--file", ".gitmodules", "--get-regexp", "\\.path$"]);
  for (const [, path] of (modules ?? "").matchAll(/\.path (.+)$/gm)) {
    const folder = `${root}/${path}`;
    if ((await topOf(folder)) === folder && (await isCloneOf(folder, wanted, host))) return folder;
  }
  return null;
}

/**
 * Finds a clone of the repository on this computer. It is a folder whose git remote `origin` is the repository, or a
 * submodule of such a folder's repository that is. Null when there is none
 * @param {Deploy} deploy
 * @param {string[]} parents
 * @return {Promise<string | null>}
 */
async function findClone(deploy, parents) {
  const wanted = deploy.nameWithOwner.toLowerCase();
  const host = hostOf(deploy);
  const roots = await repositoryRoots(parents);
  for (const root of roots) {
    if (await isCloneOf(root, wanted, host)) return root;
  }
  for (const root of roots) {
    const folder = await submoduleOf(root, wanted, host);
    if (folder) return folder;
  }
  return null;
}

/**
 * Clones the repository fresh at `path`, on a new branch made from the base
 * @param {Deploy} deploy
 * @param {string} path
 * @param {string} branch
 * @param {string} base
 */
async function cloneFresh(deploy, path, branch, base) {
  const gitlab = siteOf(deploy) === Site.GITLAB;
  const tool = gitlab ? Tool.GLAB : Tool.GH;
  const repository = gitlab && hostOf(deploy) !== GITLAB_HOST ? projectUrl(deploy) : deploy.nameWithOwner;
  const cloned = await exec(tool, ["repo", "clone", repository, path, "--", "--branch", base],
    { timeout: CLONE_TIMEOUT_MS });
  if (cloned.code !== 0) throw failure(cloned, fill(Failure.CLONE, { tool }));
  const made = await git(path, ["switch", "--no-track", "-c", branch]);
  if (made.code !== 0) throw failure(made, Failure.SWITCH);
  return path;
}

/**
 * A worktree of a clone on the new branch, made from the base's latest commit. A worktree that already has the branch
 * is returned as it stands
 * @param {string} clone
 * @param {string} path
 * @param {string} branch
 * @param {string} base
 */
async function worktreeOf(clone, path, branch, base) {
  const fetched = await git(clone, ["fetch", ORIGIN, base], CLONE_TIMEOUT_MS);
  if (fetched.code !== 0) throw failure(fetched, Failure.FETCH);
  await git(clone, ["worktree", "prune"]);
  const listed = await git(clone, ["worktree", "list", "--porcelain"]);
  const existing = worktrees(listed.stdout).find((checkout) => checkout.branch === branch)?.path;
  if (existing) return existing;
  const local = (await git(clone, ["show-ref", "--verify", "--quiet", `refs/heads/${branch}`])).code === 0;
  const added = await git(clone, local ? ["worktree", "add", path, branch]
    : ["worktree", "add", "--no-track", "-b", branch, path, `${ORIGIN}/${base}`], CLONE_TIMEOUT_MS);
  if (added.code !== 0) throw failure(added, Failure.WORKTREE);
  return path;
}

/**
 * Returns a checkout of the new branch, made from the base's latest commit. It is a worktree of a clone on this
 * computer, or a fresh clone under Herdr's worktrees folder when there is none. A branch made earlier is checked out as
 * it stands. The branch tracks nothing, so a plain push cannot land on the base
 * @param {Deploy} deploy
 * @param {string[]} parents
 * @param {string} branch
 * @param {string} base
 */
export async function checkoutOf(deploy, parents, branch, base) {
  if (base.startsWith("-")) throw new Error(fill(Failure.BAD_BRANCH, { branch: base }));
  const path = `${await worktreesFolder()}/${deploy.repo}/${slug(branch)}`;
  const clone = await findClone(deploy, parents);
  return clone ? worktreeOf(clone, path, branch, base) : cloneFresh(deploy, path, branch, base);
}

import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, stub } from "herdr";
import { CLONE_TIMEOUT_MS, GH_TIMEOUT_MS } from "../mods/deploys/config.js";
import { checkoutOf } from "../mods/deploys/checkout.js";
import { githubDeploy, gitlabDeploy } from "./fixtures/merges.js";
import { failed, ok, shell } from "./fixtures/shell.js";

const BRANCH = "fix/dev-pipeline-9";
const WORKTREES = "/home/ana/.herdr/worktrees";
const PATH = `${WORKTREES}/storefront/fix-dev-pipeline-9`;
const CLONE = "/code/storefront";
const PORCELAIN = `worktree ${CLONE}\nHEAD abc\nbranch refs/heads/dev\n`;

beforeEach(reset);

/**
 * The answers of a clone whose worktrees git can add to, with the answers that find it
 * @param {string} clone
 * @param {Record<string, any>} [answers] answers that find the clone, or that replace a step's by its key
 */
function cloneAt(clone, answers = {}) {
  stub.exec = shell({
    [`git -C ${clone} fetch origin dev`]: ok(),
    [`git -C ${clone} worktree prune`]: ok(),
    [`git -C ${clone} worktree list --porcelain`]: ok(PORCELAIN),
    [`git -C ${clone} show-ref`]: failed(),
    [`git -C ${clone} worktree add`]: ok(),
    ...answers,
  });
}

/**
 * The answers that find a folder as a clone of the storefront
 * @param {string} folder
 */
function storefrontIn(folder) {
  return { [`git -C ${folder} rev-parse --show-toplevel`]: ok(`${folder}\n`),
    [`git -C ${folder} remote get-url origin`]: ok("git@github.com:example/storefront.git\n") };
}

/** The answers of a fresh clone that succeeds */
const FRESH = Object.freeze({ "gh repo clone": ok(), "glab repo clone": ok(), [`git -C ${PATH} switch`]: ok() });

test("a clone in a terminal's folder gets a worktree on a new branch made from the base's latest commit", async () => {
  stub.panes = () => [{ cwd: `${CLONE}/src` }, {}];
  cloneAt(CLONE, { [`git -C ${CLONE}/src rev-parse --show-toplevel`]: ok(`${CLONE}\n`),
    ...storefrontIn(CLONE) });
  assert.equal(await checkoutOf(githubDeploy(), [], BRANCH, "dev"), PATH);
  assert.deepEqual(recorded.executed.map(([command, args, options]) => [command, ...args, options.timeout]).slice(2), [
    ["git", "-C", CLONE, "fetch", "origin", "dev", CLONE_TIMEOUT_MS],
    ["git", "-C", CLONE, "worktree", "prune", GH_TIMEOUT_MS],
    ["git", "-C", CLONE, "worktree", "list", "--porcelain", GH_TIMEOUT_MS],
    ["git", "-C", CLONE, "show-ref", "--verify", "--quiet", `refs/heads/${BRANCH}`, GH_TIMEOUT_MS],
    ["git", "-C", CLONE, "worktree", "add", "--no-track", "-b", BRANCH, PATH, "origin/dev", CLONE_TIMEOUT_MS],
  ]);
});

test("a branch made earlier is checked out as it stands, in its worktree or in a new one", async () => {
  stub.panes = () => [{ cwd: CLONE }];
  cloneAt(CLONE, { ...storefrontIn(CLONE),
    [`git -C ${CLONE} worktree list --porcelain`]:
      ok(`${PORCELAIN}\nworktree /wt/fix\nHEAD def\nbranch refs/heads/${BRANCH}\n`) });
  assert.equal(await checkoutOf(githubDeploy(), [], BRANCH, "dev"), "/wt/fix");
  assert.equal(recorded.executed.at(-1)?.[1].join(" "), `-C ${CLONE} worktree list --porcelain`);
  cloneAt(CLONE, { ...storefrontIn(CLONE), [`git -C ${CLONE} show-ref`]: ok() });
  assert.equal(await checkoutOf(githubDeploy(), [], BRANCH, "dev"), PATH);
  assert.deepEqual(recorded.executed.at(-1)?.[1], ["-C", CLONE, "worktree", "add", PATH, BRANCH]);
});

test("a clone is also looked for in the spaces' folders on this computer and inside the settings' repos", async () => {
  stub.spaces = () => [{ folder: "/code/rewards" }, { folder: "/srv/storefront", machine: "build-box" }, {}];
  const nested = "/home/ana/src/storefront";
  cloneAt(nested, {
    "ls -1 /home/ana/src": ok("notes\nstorefront\n"),
    "ls -1 /missing": failed("ls: /missing: No such file or directory"),
    "ls -1 /locked": new Error("EACCES"),
    "git -C /code/rewards rev-parse --show-toplevel": ok("/code/rewards"),
    "git -C /code/rewards remote get-url origin": ok("git@gitlab.com:example/rewards.git"),
    "git -C /home/ana/src/notes rev-parse": failed("fatal: not a git repository"),
    [`git -C ${nested} rev-parse --show-toplevel`]: ok(nested),
    [`git -C ${nested} remote get-url origin`]: ok("https://github.com/Example/Storefront"),
  });
  assert.equal(await checkoutOf(githubDeploy(), ["~/src", "/missing", "/locked"], BRANCH, "dev"), PATH);
  const folders = recorded.executed.filter(([command]) => command === "git").map(([, args]) => args[1]);
  assert.ok(!folders.includes("/srv/storefront"), "a space on another machine is not looked in");
  assert.equal(recorded.executed.at(-1)?.[1][1], nested);
});

test("a clone is found as a checked-out submodule of a repository on this computer", async () => {
  const shop = "/code/shop";
  const vendored = `${shop}/vendor/storefront`;
  const modules = ["submodule.docs.url", "submodule.theme.url git@github.com:example/theme.git",
    "submodule.lost.url git@github.com:example/storefront.git",
    "submodule.empty.url git@github.com:example/storefront.git",
    "submodule.front.url https://github.com/example/storefront.git"].join("\n");
  stub.panes = () => [{ cwd: "/code/blog" }, { cwd: shop }];
  cloneAt(vendored, {
    "git -C /code/blog rev-parse --show-toplevel": ok("/code/blog"),
    "git -C /code/blog remote get-url origin": new Error("EAGAIN"),
    "git -C /code/blog config": failed(),
    [`git -C ${shop} rev-parse --show-toplevel`]: ok(shop),
    [`git -C ${shop} remote get-url origin`]: ok("git@github.com:example/shop.git"),
    [`git -C ${shop} config --file .gitmodules --get-regexp url`]: ok(modules),
    [`git -C ${shop} config --file .gitmodules submodule.lost.path`]: failed(),
    [`git -C ${shop} config --file .gitmodules submodule.empty.path`]: ok("vendor/empty"),
    [`git -C ${shop}/vendor/empty rev-parse`]: ok(shop),
    [`git -C ${shop} config --file .gitmodules submodule.front.path`]: ok("vendor/storefront"),
    [`git -C ${vendored} rev-parse`]: ok(vendored),
  });
  assert.equal(await checkoutOf(githubDeploy(), [], BRANCH, "dev"), PATH);
  assert.equal(recorded.executed.at(-1)?.[1][1], vendored);
});

test("with no clone on this computer, the repository is cloned fresh on the new branch", async () => {
  stub.panes = () => [{ cwd: "/tmp" }, { cwd: "/code/unreadable" }];
  stub.exec = shell({ ...FRESH, "git -C /tmp rev-parse": failed("fatal: not a git repository"),
    "git -C /code/unreadable": new Error("EACCES") });
  assert.equal(await checkoutOf(githubDeploy(), [], BRANCH, "dev"), PATH);
  assert.deepEqual(recorded.executed.slice(-2).map(([command, args, options]) => [command, ...args, options.timeout]), [
    ["gh", "repo", "clone", "example/storefront", PATH, "--", "--branch", "dev", CLONE_TIMEOUT_MS],
    ["git", "-C", PATH, "switch", "--no-track", "-c", BRANCH, GH_TIMEOUT_MS],
  ]);
});

test("a GitLab repository is cloned with glab, by its page on a self-managed GitLab", async () => {
  stub.exec = shell({ ...FRESH, [`git -C ${WORKTREES}/rewards/`]: ok() });
  await checkoutOf(gitlabDeploy(), [], BRANCH, "dev");
  assert.deepEqual(recorded.executed[0].slice(0, 2), ["glab", ["repo", "clone", "example/rewards",
    `${WORKTREES}/rewards/fix-dev-pipeline-9`, "--", "--branch", "dev"]]);
  await checkoutOf(gitlabDeploy({ url: "https://gitlab.example.com/example/rewards/-/merge_requests/540" }), [], BRANCH,
    "dev");
  assert.equal(recorded.executed[2][1][2], "https://gitlab.example.com/example/rewards");
});

test("Herdr's worktrees folder comes from its settings, else it is ~/.herdr/worktrees", async () => {
  /** @type {string[]} */
  const read = [];
  stub.exec = shell({ "gh repo clone": ok(), git: ok() });
  const files = ['{ "worktrees": { "directory": "~/worktrees//" } }', "{ not json", '{ "worktrees": 4 }', null];
  for (const settings of files) {
    stub.readTextFile = async (path) => { read.push(path); return settings; };
    await checkoutOf(githubDeploy(), [], BRANCH, "dev");
  }
  assert.deepEqual(recorded.executed.filter(([command]) => command === "gh").map(([, args]) => args[3]),
    [`/home/ana/worktrees/storefront/fix-dev-pipeline-9`, PATH, PATH, PATH]);
  assert.deepEqual([...new Set(read)], ["/herdr/settings.json"]);
});

test("a clone or a switch that fails names what went wrong, from the last line it printed", async () => {
  /**
   * The error a fresh clone gives with these answers
   * @param {Record<string, any>} answers
   */
  const failure = async (answers) => {
    stub.exec = shell({ ...FRESH, ...answers });
    return checkoutOf(githubDeploy(), [], BRANCH, "dev").then(() => null, (error) => error.message);
  };
  assert.equal(await failure({ "gh repo clone": failed("Cloning into…\nfatal: repository not found\n") }),
    "fatal: repository not found");
  assert.equal(await failure({ "gh repo clone": failed("", 1, "error: no space left\n") }), "error: no space left");
  assert.equal(await failure({ "gh repo clone": failed() }), "gh repo clone failed");
  assert.equal(await failure({ [`git -C ${PATH} switch`]: failed() }), "git switch failed");
});

test("a fetch or a new worktree that fails names what went wrong", async () => {
  stub.panes = () => [{ cwd: CLONE }];
  cloneAt(CLONE, { ...storefrontIn(CLONE), [`git -C ${CLONE} fetch origin dev`]: failed() });
  await assert.rejects(checkoutOf(githubDeploy(), [], BRANCH, "dev"), { message: "git fetch failed" });
  cloneAt(CLONE, { ...storefrontIn(CLONE),
    [`git -C ${CLONE} fetch origin dev`]: failed("fatal: couldn't find remote ref dev") });
  await assert.rejects(checkoutOf(githubDeploy(), [], BRANCH, "dev"),
    { message: "fatal: couldn't find remote ref dev" });
  cloneAt(CLONE, { ...storefrontIn(CLONE), [`git -C ${CLONE} worktree add`]: failed() });
  await assert.rejects(checkoutOf(githubDeploy(), [], BRANCH, "dev"), { message: "git worktree add failed" });
});

test("a base git would read as an option is refused before anything runs", async () => {
  await assert.rejects(checkoutOf(githubDeploy(), [], BRANCH, "--upload-pack=touch"),
    { message: '"--upload-pack=touch" is not a branch name git accepts' });
  assert.deepEqual(recorded.executed, []);
});

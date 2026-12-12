import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, stub } from "herdr";
import { GH_TIMEOUT_MS } from "../mods/deploys/config.js";
import { MissingTool, Tool, cli, githubApi, githubGraphql, gitlabGraphql, orNull } from "../mods/deploys/cli.js";
import { failed, json, ok, shell } from "./fixtures/shell.js";

beforeEach(reset);

const QUERY = "{ viewer { login } }";

/**
 * Whether an error says that a tool is missing, with this hint
 * @param {string} hint
 */
const missing = (hint) => (/** @type {unknown} */ error) => error instanceof MissingTool && error.message === hint;

test("a tool that cannot start says how to install it", async () => {
  stub.exec = shell({ gh: new Error("ENOENT"), glab: new Error("ENOENT") });
  await assert.rejects(cli(Tool.GH, ["api", "user"]), missing("Install the GitHub CLI (gh), then run gh auth login"));
  await assert.rejects(cli(Tool.GLAB, ["api", "user"]),
    missing("Install the GitLab CLI (glab), then run glab auth login"));
});

test("a tool that fails gives the first line it printed, without glab's prefix, or its exit code", async () => {
  stub.exec = shell({ "glab api": failed("glab: 401 Unauthorized\nRun glab auth login"), "gh api": failed("", 4) });
  await assert.rejects(cli(Tool.GLAB, ["api", "user"]), { message: "401 Unauthorized" });
  await assert.rejects(cli(Tool.GH, ["api", "user"]), { message: "gh ended with code 4" });
});

test("an answer with errors and no data fails with the first error, and one with data is read", async () => {
  stub.exec = shell({ "gh api graphql": json({ errors: [{ message: "Bad credentials" }] }),
    "glab api graphql": json({ errors: [{ message: "Field is deprecated" }], data: { currentUser: null } }),
    "gh api repos": ok("{}") });
  await assert.rejects(githubGraphql(QUERY), { message: "Bad credentials" });
  assert.deepEqual(await gitlabGraphql(QUERY, { host: "" }), { errors: [{ message: "Field is deprecated" }],
    data: { currentUser: null } });
  assert.deepEqual(await githubApi("repos/example/storefront"), {});
});

test("each question goes to its tool, with the timeout, and to a self-managed GitLab by its host", async () => {
  stub.exec = shell({ gh: json({ data: {} }), glab: json({ data: {} }) });
  await githubApi("repos/example/storefront");
  await githubGraphql(QUERY);
  await gitlabGraphql(QUERY, { host: "" });
  await gitlabGraphql(QUERY, { host: "gitlab.example.com" });
  assert.deepEqual(recorded.executed, [
    ["gh", ["api", "repos/example/storefront"], { timeout: GH_TIMEOUT_MS }],
    ["gh", ["api", "graphql", "-f", `query=${QUERY}`], { timeout: GH_TIMEOUT_MS }],
    ["glab", ["api", "graphql", "-f", `query=${QUERY}`], { timeout: GH_TIMEOUT_MS }],
    ["glab", ["api", "graphql", "--hostname", "gitlab.example.com", "-f", `query=${QUERY}`],
      { timeout: GH_TIMEOUT_MS }],
  ]);
});

test("a question that may fail answers null instead", async () => {
  assert.equal(await orNull(Promise.reject(new Error("offline"))), null);
  assert.deepEqual(await orNull(Promise.resolve({ data: {} })), { data: {} });
});

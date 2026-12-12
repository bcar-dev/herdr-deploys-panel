import { test } from "node:test";
import assert from "node:assert/strict";
import {
  datadogUrl, gitlabOrigin, hostOf, projectUrl, reference, remotePath, servicePattern,
} from "../../mods/deploys/lib/links.js";
import { MERGE_URL, NOW, PULL_URL, githubDeploy, gitlabDeploy } from "../fixtures/merges.js";

const SELF_MANAGED = "https://gitlab.example.com/example/rewards/-/merge_requests/540";

test("a merge's number reads as its site writes it", () => {
  assert.equal(reference(githubDeploy()), "#118");
  assert.equal(reference(gitlabDeploy()), "!540");
});

test("a merge's host and origin come from its page, with the sites' own when it has none", () => {
  assert.equal(hostOf(githubDeploy()), "github.com");
  assert.equal(hostOf(gitlabDeploy({ url: SELF_MANAGED })), "gitlab.example.com");
  assert.equal(hostOf(githubDeploy({ url: "storefront#118" })), "github.com");
  assert.equal(gitlabOrigin(SELF_MANAGED), "https://gitlab.example.com");
  assert.equal(gitlabOrigin("rewards!540"), "https://gitlab.com");
});

test("a repository's page is its merge's page without the merge", () => {
  assert.equal(projectUrl(gitlabDeploy({ url: SELF_MANAGED })), "https://gitlab.example.com/example/rewards");
  assert.equal(projectUrl(gitlabDeploy({ url: MERGE_URL })), "https://gitlab.com/example/rewards");
  assert.equal(projectUrl(githubDeploy({ url: `${PULL_URL}/files` })), "https://github.com/example/storefront");
});

test("a clone is found by its remote, on the merge's host", () => {
  assert.equal(remotePath("git@github.com:Example/Storefront.git\n", "github.com"), "example/storefront");
  assert.equal(remotePath("https://gitlab.com/example/sub/rewards", "gitlab.com"), "example/sub/rewards");
  assert.equal(remotePath("ssh://git@gitlab.example.com:2222/example/rewards.git/", "gitlab.example.com"),
    "example/rewards");
  assert.equal(remotePath("git@gitlab.com:example/storefront.git", "github.com"), null);
  assert.equal(remotePath("https://githubXcom/example/storefront", "github.com"), null, "a dot in a host is a dot");
});

test("the live tail link filters on the environment and the service, and streams", () => {
  const url = datadogUrl("app.datadoghq.com", "staging", servicePattern("storefront", {}), NOW);
  assert.ok(url.startsWith("https://app.datadoghq.com/logs/livetail?query=env%3Astaging%20service%3Astorefront-*&"));
  assert.match(url, /&live=true$/);
  assert.match(url, /refresh_mode=sliding/);
  assert.match(url, new RegExp(`from_ts=${NOW - 15 * 60_000}&to_ts=${NOW}&`));
  assert.equal(servicePattern("storefront", { storefront: " front-* " }), "front-*");
  assert.equal(servicePattern("storefront", { storefront: " " }), "storefront-*");
});

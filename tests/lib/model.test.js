import { test } from "node:test";
import assert from "node:assert/strict";
import { Site, byEnvironment, isFinal, siteOf } from "../../mods/deploys/lib/model.js";
import { readSettings } from "../../mods/deploys/lib/settings.js";
import { PRODUCTION, STAGING, githubDeploy, gitlabDeploy } from "../fixtures/merges.js";

test("a deploy read before GitLab was supported has no site, and is GitHub's", () => {
  const { site: _site, ...older } = githubDeploy();
  assert.equal(siteOf(/** @type {Deploy} */ (older)), Site.GITHUB);
  assert.equal(siteOf(gitlabDeploy()), Site.GITLAB);
});

test("the environment that takes merges from another is the end of the line", () => {
  const settings = readSettings({});
  assert.equal(isFinal(settings, "production"), true);
  assert.equal(isFinal(settings, "staging"), false);
  assert.equal(isFinal(settings, "preview"), false);
});

test("deploys are grouped by environment, production first, then in the settings' order, and unnamed ones last", () => {
  const settings = readSettings({ environments: [STAGING, { branch: "qa", name: "qa" }, PRODUCTION] });
  const deploys = ["preview", "qa", "staging", "production", "staging"]
    .map((environment, number) => githubDeploy({ environment, number }));
  assert.deepEqual(byEnvironment(settings, deploys).map((group) =>
    [group.name, group.final, group.deploys.map((deploy) => deploy.number)]),
  [["production", true, [3]], ["staging", false, [2, 4]], ["qa", false, [1]], ["preview", false, [0]]]);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { Site, isFinal, siteOf } from "../../mods/deploys/lib/model.js";
import { readSettings } from "../../mods/deploys/lib/settings.js";
import { githubDeploy, gitlabDeploy } from "../fixtures/merges.js";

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

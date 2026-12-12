import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PIPELINE_PROMPT, findNode, readSettings } from "../../mods/deploys/lib/settings.js";
import { PRODUCTION, STAGING } from "../fixtures/merges.js";

test("settings default to dev for staging and main from dev for production", () => {
  const settings = readSettings({});
  assert.equal(settings.windowMinutes, 60);
  assert.deepEqual(settings.environments, [STAGING, PRODUCTION]);
  assert.equal(settings.site, "app.datadoghq.com");
  assert.deepEqual([settings.owners, settings.services], [[], {}]);
  assert.deepEqual(readSettings(/** @type {any} */ (null)), settings, "a block without props takes the defaults");
});

test("the button's own window, environments, accounts and Datadog site replace the defaults", () => {
  const own = readSettings({ window_minutes: 30, owners: ["example", 4, "ana-dev"],
    environments: [{ branch: "develop", name: "staging" }, { branch: 1 },
      { branch: "live", name: "prod", from: "develop" }],
    datadog: { site: "app.datadoghq.eu", services: { storefront: "front-*" } } });
  assert.deepEqual(own.environments, [{ branch: "develop", name: "staging" },
    { branch: "live", name: "prod", from: "develop" }]);
  assert.equal(own.windowMinutes, 30);
  assert.deepEqual(own.owners, ["example", "ana-dev"]);
  assert.equal(own.site, "app.datadoghq.eu");
  assert.deepEqual(own.services, { storefront: "front-*" });
});

test("settings it cannot read fall back to the defaults", () => {
  const settings = readSettings({ window_minutes: -5, environments: [{ name: "staging" }], owners: "example",
    datadog: { site: "", services: "front-*" } });
  assert.equal(settings.windowMinutes, 60);
  assert.deepEqual(settings.environments, [STAGING, PRODUCTION]);
  assert.deepEqual(settings.owners, []);
  assert.equal(settings.site, "app.datadoghq.com");
  assert.deepEqual(settings.services, {});
  assert.deepEqual(readSettings({ datadog: { services: null } }).services, {});
});

test("GitLab is on by default, on gitlab.com and in your groups, and gitlab: false turns it off", () => {
  assert.deepEqual(readSettings({}).gitlab, { host: "", groups: [] });
  assert.deepEqual(readSettings({ gitlab: { host: " gitlab.example.com ", groups: ["example", 2] } }).gitlab,
    { host: "gitlab.example.com", groups: ["example"] });
  assert.equal(readSettings({ gitlab: false }).gitlab, null);
});

test("the agent's settings take a key or a command, the clones' folders and the first message", () => {
  const settings = readSettings({});
  assert.deepEqual([settings.agent, settings.repos], [[], []]);
  assert.equal(settings.pipelinePrompt, DEFAULT_PIPELINE_PROMPT);
  assert.match(settings.pipelinePrompt,
    /^Job \{job\} on pipeline \{pipeline\} is failing, investigate and fix on branch \{branch\}\./);
  assert.equal(readSettings({ agent: " claude " }).agent, "claude");
  const own = readSettings({ agent: ["claude", 1, "--model", "opus"], repos: ["~/code", 2],
    pipeline_prompt: "Fix {job}" });
  assert.deepEqual([own.agent, own.repos, own.pipelinePrompt],
    [["claude", "--model", "opus"], ["~/code"], "Fix {job}"]);
  assert.equal(readSettings({ pipeline_prompt: "  " }).pipelinePrompt, DEFAULT_PIPELINE_PROMPT);
});

test("a layout node is found depth first, and nothing is found in no layout", () => {
  const layout = { id: "root",
    children: [{ id: "bar", children: [{ id: "button" }] }, { id: "button" }, { id: "panel" }] };
  assert.equal(findNode(layout, (node) => node.id === "button"), layout.children[0].children?.[0]);
  assert.equal(findNode(layout, (node) => node.id === "panel"), layout.children[2]);
  assert.equal(findNode(layout, (node) => node.id === "dock"), null);
  assert.equal(findNode(null, () => true), null);
});

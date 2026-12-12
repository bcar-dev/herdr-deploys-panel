import { test } from "node:test";
import assert from "node:assert/strict";
import { age, fill, lasting, median, short, span, tooltip } from "../../mods/deploys/lib/format.js";
import { NOW, PRODUCTION, ago, githubDeploy, gitlabDeploy } from "../fixtures/merges.js";

test("a template takes each value by its name, and keeps a name it has no value for", () => {
  assert.equal(fill("{repo} to {environment}", { repo: "storefront", environment: "staging" }),
    "storefront to staging");
  assert.equal(fill("{repo} in {window}", { repo: "rewards" }), "rewards in {window}");
});

test("a length is rounded up to seconds, minutes or hours, so it never shows 0", () => {
  assert.equal(short(1), "1s");
  assert.equal(short(40_000), "40s");
  assert.equal(short(60_000), "1m");
  assert.equal(short(4 * 60_000 + 1), "5m");
  assert.equal(short(150 * 60_000), "3h");
});

test("an age says now for the first minute, then minutes, hours and days", () => {
  assert.equal(age(ago(0.5), NOW), "now");
  assert.equal(age("not a date", NOW), "now");
  assert.equal(age("2026-12-11T11:48:00Z", NOW), "12m");
  assert.equal(age(ago(5 * 60 + 10), NOW), "5h");
  assert.equal(age("2026-12-09T11:48:00Z", NOW), "2d");
});

test("the window reads in its largest whole unit", () => {
  assert.equal(span(60), "the last hour");
  assert.equal(span(90), "the last 90 minutes");
  assert.equal(span(120), "the last 2 hours");
  assert.equal(span(1440), "the last day");
  assert.equal(lasting(60), "an hour");
  assert.equal(lasting(30), "30 minutes");
  assert.equal(lasting(1), "a minute");
  assert.equal(lasting(2880), "2 days");
});

test("the median leaves out lengths that are not known", () => {
  assert.equal(median([700, 0, 500, -1, 600]), 600);
  assert.equal(median([0, -5]), null);
  assert.equal(median([]), null);
});

test("the button's tooltip counts the deploys and names each one's service and environment", () => {
  const release = githubDeploy({ repo: "storefront-proxy", environment: PRODUCTION.name });
  assert.equal(tooltip([release, gitlabDeploy()], 60),
    "2 deploys in the last hour: storefront-proxy to production, rewards to staging");
  assert.equal(tooltip([gitlabDeploy()], 120), "1 deploy in the last 2 hours: rewards to staging");
  assert.equal(tooltip([], 90), "Nothing deployed in the last 90 minutes");
});

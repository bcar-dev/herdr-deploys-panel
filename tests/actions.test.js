import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { recorded, reset, stub } from "herdr";
import { fixPipeline, openPage, runDeployJob } from "../mods/deploys/actions.js";
import { Run, Work } from "../mods/deploys/lib/model.js";
import { readSettings } from "../mods/deploys/lib/settings.js";
import { work } from "../mods/deploys/store.js";
import { MERGE_URL, PIPELINE_URL, PULL_URL, RUN_URL, check, githubDeploy, gitlabDeploy } from "./fixtures/merges.js";
import { Question, asked, failed, json, ok, shell } from "./fixtures/shell.js";

const WORKTREES = "/home/ana/.herdr/worktrees";
/** The agents Herdr knows, the first not installed */
const AGENTS = [{ key: "codex", installed: false, run: ["codex"] },
  { key: "claude", installed: true, run: ["claude"] }];
/** The answers of a fresh clone of any repository, which succeeds */
const CLONES = Object.freeze({ "gh repo clone": ok(), "glab repo clone": ok(), git: ok() });

beforeEach(reset);

/** Lets the work a call started without waiting for it end */
const settled = () => new Promise((resolve) => { setImmediate(resolve); });

/** A pull request merged into dev whose unit tests failed */
function failedPull() {
  return githubDeploy({ checks: [check({ name: "unit", run: Run.FAILED })] });
}

/** The space each agent was started in */
const spaces = () => recorded.ran.filter(([command]) => command === "space.new").map(([, space]) => space);

test("a web page opens in the browser with the platform's opener", async () => {
  openPage(PULL_URL);
  stub.window = () => ({ platform: "linux", visible: true });
  openPage("HTTPS://example.com/logs");
  stub.window = () => null;
  openPage(MERGE_URL);
  await settled();
  assert.deepEqual(recorded.executed.map(([command, args]) => [command, ...args]),
    [["open", PULL_URL], ["xdg-open", "HTTPS://example.com/logs"], ["open", MERGE_URL]]);
  assert.deepEqual(recorded.notified, []);
});

test("anything but an https address is never opened", async () => {
  for (const url of [null, undefined, "", "http://example.com", "file:///etc/hosts", "javascript:alert(1)"]) {
    openPage(url);
  }
  await settled();
  assert.deepEqual(recorded.executed, []);
});

test("a page that cannot open says so", async () => {
  stub.exec = async () => { throw new Error("ENOENT"); };
  openPage(PULL_URL);
  await settled();
  assert.deepEqual(recorded.notified, [{ title: `Could not open ${PULL_URL}`, level: "error" }]);
});

test("a failed pipeline's agent starts in a new space, on a fresh branch, with the failed jobs to fix", async () => {
  /** @type {Record<string, string>[]} */
  const during = [];
  stub.knownAgents = async () => { during.push(work()); return AGENTS; };
  stub.exec = shell(CLONES);
  await fixPipeline(failedPull(), readSettings({}));
  assert.deepEqual(during, [{ [PULL_URL]: Work.STARTING }], "the row shows the agent starting meanwhile");
  assert.deepEqual(work(), {});
  const [space] = spaces();
  assert.deepEqual({ ...space, task: undefined }, { name: "storefront#118",
    folder: `${WORKTREES}/storefront/fix-dev-pipeline-9`, tab: "pipeline", argv: ["claude"], task: undefined });
  assert.match(space.task, new RegExp(`^Job ${RUN_URL}/job/31 on pipeline ${RUN_URL} is failing, investigate and fix`
    + " on branch fix/dev-pipeline-9\\."));
  assert.match(space.task, /open a pull request into dev$/);
});

test("on GitLab, the agent is told the jobs GitLab says failed", async () => {
  const jobs = { data: { project: { pipeline: { jobs: { nodes: [{ name: "rspec", webPath: "/example/rewards/-/jobs/31",
    allowFailure: false }] } } } } };
  stub.knownAgents = async () => AGENTS;
  stub.exec = shell({ [Question.JOBS]: json(jobs), ...CLONES });
  await fixPipeline(gitlabDeploy(), readSettings({}));
  const [space] = spaces();
  assert.equal(space.name, "rewards!540");
  assert.match(space.task, new RegExp(`^Job https://gitlab.com/example/rewards/-/jobs/31 on pipeline ${PIPELINE_URL}`));
  assert.match(space.task, /open a merge request into dev$/);
});

test("the agent is the settings' command, else the agent their key names, else the first one installed", async () => {
  stub.knownAgents = async () => AGENTS;
  stub.exec = shell(CLONES);
  for (const agent of [["claude", "--model", "opus"], "codex", "aider", "", undefined]) {
    await fixPipeline(failedPull(), readSettings({ agent }));
  }
  assert.deepEqual(spaces().map((space) => space.argv),
    [["claude", "--model", "opus"], ["codex"], ["claude"], ["claude"], ["claude"]]);
});

test("with no agent installed, or none Herdr can list, the merge says so and its row shows its pipeline", async () => {
  for (const agents of [async () => [], async () => { throw new Error("offline"); }]) {
    stub.knownAgents = agents;
    await fixPipeline(failedPull(), readSettings({}));
  }
  const notice = { title: "Could not start an agent on storefront#118",
    body: "No agent installed: name one in the deploys button's settings (agent)", level: "error" };
  assert.deepEqual(recorded.notified, [notice, notice]);
  assert.deepEqual([spaces(), work()], [[], {}]);
});

test("a deploy job plays, then the merges are read again; a job that does not play says why", async () => {
  const deploy = gitlabDeploy({ job: { id: "gid://gitlab/Ci::Build/5", run: Run.MERGED, playable: true } });
  stub.exec = shell({ [Question.PLAY]: json({ data: { jobPlay: { errors: [] } } }) });
  await runDeployJob(deploy, readSettings({ owners: ["example"], gitlab: false }));
  assert.equal(asked(recorded, Question.PLAY), 1);
  assert.match(recorded.executed[0][1][3], /^query=mutation \{ jobPlay/, "the play comes first");
  assert.equal(asked(recorded, Question.MERGES), 1, "then the merges are read");
  assert.deepEqual(recorded.notified, []);
  stub.exec = shell({ [Question.PLAY]: json({ data: { jobPlay: { errors: ["Unplayable job"] } } }) });
  await runDeployJob(deploy, readSettings({}));
  assert.deepEqual(recorded.notified, [{ title: "Could not run the deploy job of rewards!540", body: "Unplayable job",
    level: "error" }]);
});

test("a checkout that fails names its error, and one that throws anything else names it too", async () => {
  stub.knownAgents = async () => AGENTS;
  stub.exec = shell({ "gh repo clone": failed("fatal: repository not found") });
  await fixPipeline(failedPull(), readSettings({}));
  stub.exec = async () => { throw "the machine went to sleep"; };
  await fixPipeline(failedPull(), readSettings({}));
  assert.deepEqual(recorded.notified.map((notice) => notice.body),
    ["fatal: repository not found", "the machine went to sleep"]);
  assert.deepEqual(work(), {});
});

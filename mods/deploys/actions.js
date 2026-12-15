import { exec, knownAgents, notify, run, window } from "herdr";
import { checkoutOf } from "./checkout.js";
import { failedGithubJobs } from "./lib/github.js";
import { fixBase, fixBranch, pipelinePrompt } from "./lib/fix.js";
import { fill } from "./lib/format.js";
import { reference } from "./lib/links.js";
import { Site, Work, siteOf } from "./lib/model.js";
import { failedGitlabJobs, playDeployJob } from "./sources.js";
import { refresh, setWork } from "./store.js";

const WEB_ADDRESS = /^https:\/\//i;
/** The command that opens a page in the browser, by platform. Any other platform uses OTHER */
const Opener = Object.freeze({ LINUX: "xdg-open", OTHER: "open" });
const LINUX = "linux";
const NEW_SPACE = "space.new";
/** The tab the agent starts in, in its new space */
const AGENT_TAB = "pipeline";
const Level = Object.freeze({ ERROR: "error" });
/** The notices and errors the actions give */
const Notice = Object.freeze({
  OPEN_FAILED: "Could not open {url}",
  NO_AGENT: "No agent installed: name one in the deploys button's settings (agent)",
  AGENT_FAILED: "Could not start an agent on {name}",
  DEPLOY_FAILED: "Could not run the deploy job of {name}",
});

/**
 * Opens a web page in the browser. Anything but an https address is ignored, so a click never opens a file or an app
 * @param {string | null | undefined} url
 */
export function openPage(url) {
  if (!url || !WEB_ADDRESS.test(url)) return;
  const opener = window()?.platform === LINUX ? Opener.LINUX : Opener.OTHER;
  exec(opener, [url]).catch(() => notify({ title: fill(Notice.OPEN_FAILED, { url }), level: Level.ERROR }));
}

/** @param {unknown} error */
function messageOf(error) {
  return error instanceof Error ? error.message : String(error);
}

/**
 * The agent to start. It is the settings' command, or the agent their key names, else the first installed agent
 * Herdr knows
 * @param {string | string[]} named
 * @return {Promise<string[]>}
 */
async function agentCommand(named) {
  if (Array.isArray(named) && named.length) return named;
  const agents = await knownAgents().catch(() => /** @type {Awaited<ReturnType<typeof knownAgents>>} */ ([]));
  const chosen = (typeof named === "string" && named ? agents.find((agent) => agent.key === named) : null)
    ?? agents.find((agent) => agent.installed);
  if (!chosen) throw new Error(Notice.NO_AGENT);
  return chosen.run;
}

/**
 * The failed jobs and their pipelines. GitLab is asked for its failed jobs, and GitHub's are the failed checks
 * @param {Deploy} deploy
 * @param {DeploySettings} settings
 */
function failedJobs(deploy, settings) {
  if (siteOf(deploy) === Site.GITLAB) return failedGitlabJobs(deploy, settings);
  return Promise.resolve(failedGithubJobs(deploy));
}

/**
 * Hands a merge's failed pipeline to an agent. The agent starts in a new space, on a new branch made from the latest
 * commit of the branch the fix goes to. Its first message names the failed jobs and their pipeline. The agent pushes
 * the branch and opens a pull or merge request
 * @param {Deploy} deploy
 * @param {DeploySettings} settings the button's
 */
export async function fixPipeline(deploy, settings) {
  const name = `${deploy.repo}${reference(deploy)}`;
  setWork(deploy.url, Work.STARTING);
  try {
    const argv = await agentCommand(settings.agent);
    const failed = await failedJobs(deploy, settings);
    const base = fixBase(settings, deploy);
    const branch = fixBranch(deploy);
    const folder = await checkoutOf(deploy, settings.repos, branch, base);
    run(NEW_SPACE, { name, folder, tab: AGENT_TAB, argv,
      task: pipelinePrompt(settings.pipelinePrompt, deploy, failed, branch, base) });
  } catch (error) {
    notify({ title: fill(Notice.AGENT_FAILED, { name }), body: messageOf(error), level: Level.ERROR });
  } finally {
    setWork(deploy.url, null);
  }
}

/**
 * Plays a merge's deploy job on GitLab, then reads the merges again, so its row shows the deploy under way
 * @param {Deploy} deploy one with a deploy job
 * @param {DeploySettings} settings the button's
 */
export async function runDeployJob(deploy, settings) {
  try {
    await playDeployJob(/** @type {DeployJob} */ (deploy.job), settings);
    await refresh(settings, true);
  } catch (error) {
    notify({ title: fill(Notice.DEPLOY_FAILED, { name: `${deploy.repo}${reference(deploy)}` }), body: messageOf(error),
      level: Level.ERROR });
  }
}

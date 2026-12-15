import { Run, Site } from "../../mods/deploys/lib/model.js";

const MINUTE = 60_000;
const OWNER = "example";
const WORKFLOW = 7;
/** The production release's deploy is known to take this long, so its row shows the time left */
const RELEASE_LENGTH = 6 * MINUTE;
const Environment = Object.freeze({ STAGING: "staging", PRODUCTION: "production" });
const Branch = Object.freeze({ DEV: "dev", MAIN: "main" });

/**
 * @typedef {{ number: number, repo: string, title: string, minutes: number, production?: boolean, gitlab?: boolean,
 *   merged?: boolean, checks: { run: string, startedMinutes?: number }[] }} Sample `merged` gives it a deploy job that
 *   waits to be played
 */

/**
 * A made-up deploy, merged `minutes` ago
 * @param {Sample} sample
 * @param {number} now
 * @return {Deploy}
 */
function deploy({ number, repo, title, minutes, production = false, gitlab = false, merged = false, checks }, now) {
  const url = gitlab ? `https://gitlab.com/${OWNER}/${repo}/-/merge_requests/${number}`
    : `https://github.com/${OWNER}/${repo}/pull/${number}`;
  return {
    url, number, title, repo, owner: OWNER, nameWithOwner: `${OWNER}/${repo}`,
    base: production ? Branch.MAIN : Branch.DEV,
    head: production ? Branch.DEV : `feature-${number}`, mergedAt: new Date(now - minutes * MINUTE).toISOString(),
    author: null, assignees: [], environment: production ? Environment.PRODUCTION : Environment.STAGING,
    release: production, mine: true, site: gitlab ? Site.GITLAB : Site.GITHUB, sha: null,
    job: merged ? { id: `gid://gitlab/Ci::Build/${number}`, run: Run.MERGED, playable: true } : null,
    checks: checks.map((check, nth) => ({
      name: nth ? `deploy-${nth}` : "deploy", run: check.run, url: `${url}/checks`, detailsUrl: null,
      startedAt: new Date(now - (check.startedMinutes ?? minutes) * MINUTE).toISOString(), workflow: WORKFLOW,
      runId: number,
    })),
  };
}

/**
 * Made-up deploys that, between them, show every look a row takes, newest first. They are deploying with the time left
 * and without, starting, failed, merged with a deploy job to play, deployed to production and to staging, and without
 * a pipeline, from both sites
 * @param {number} now
 * @return {{ deploys: Deploy[], durations: Record<string, number> }}
 */
export function samples(now) {
  return {
    deploys: [
      deploy({ number: 918, repo: "catalog", title: "feat: split the price export by store", minutes: 2, gitlab: true,
        checks: [] }, now),
      deploy({ number: 4120, repo: "storefront", title: "Release: dev into main", minutes: 3, production: true,
        checks: [{ run: Run.RUNNING, startedMinutes: 2 }] }, now),
      deploy({ number: 917, repo: "auth", title: "fix: keep the session when the token refreshes", minutes: 6,
        gitlab: true, checks: [{ run: Run.RUNNING, startedMinutes: 5 }, { run: Run.PASSED }] }, now),
      deploy({ number: 540, repo: "rewards", title: "feat: list a group's members", minutes: 14, gitlab: true,
        checks: [{ run: Run.FAILED }] }, now),
      deploy({ number: 323, repo: "reports", title: "feat: export a group's dependencies", minutes: 20, gitlab: true,
        merged: true, checks: [{ run: Run.PASSED }] }, now),
      deploy({ number: 4102, repo: "storefront", title: "chore: bump the date picker", minutes: 25,
        checks: [{ run: Run.PASSED }] }, now),
      deploy({ number: 912, repo: "loyalty", title: "Release: dev into main", minutes: 38, production: true,
        gitlab: true,
        checks: [{ run: Run.PASSED }] }, now),
      deploy({ number: 77, repo: "checkout", title: "docs: the webhook retry policy", minutes: 52, checks: [] }, now),
    ],
    durations: { [`${WORKFLOW}@${Branch.MAIN}`]: RELEASE_LENGTH },
  };
}

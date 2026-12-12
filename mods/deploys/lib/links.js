import { Site, siteOf } from "./model.js";

const GITHUB_HOST = "github.com";
const GITLAB_ORIGIN = "https://gitlab.com";
/** How far back the live tail's first page reaches. It streams from then on */
const LIVE_TAIL_SEED_MS = 15 * 60_000;
/**
 * The mark before a merge's number on each site
 * @type {Lookup<string>}
 */
const REFERENCE_MARKS = Object.freeze({ [Site.GITHUB]: "#", [Site.GITLAB]: "!" });

/**
 * A merge's number as its site writes it, such as "#12" for a pull request or "!491" for a merge request
 * @param {Deploy} deploy
 */
export function reference(deploy) {
  return `${REFERENCE_MARKS[siteOf(deploy)]}${deploy.number}`;
}

/**
 * A GitLab page's origin, such as "https://gitlab.example.com". GitLab.com's when the page has none
 * @param {string} url
 */
export function gitlabOrigin(url) {
  return String(url).match(/^https?:\/\/[^/]+/)?.[0] ?? GITLAB_ORIGIN;
}

/**
 * The host a merge's page is on, such as github.com or a self-managed GitLab's
 * @param {Deploy} deploy
 */
export function hostOf(deploy) {
  return String(deploy.url).match(/^https?:\/\/([^/]+)/)?.[1] ?? GITHUB_HOST;
}

/**
 * The repository's page, from a merge's. glab clones from this on a self-managed GitLab
 * @param {Deploy} deploy
 */
export function projectUrl(deploy) {
  return deploy.url.replace(/\/-\/merge_requests\/.*$/, "").replace(/\/pull\/\d+.*$/, "");
}

/**
 * A remote's repository path in lower case, such as "g/sub/r" for "git@gitlab.com:g/sub/r.git" or
 * "https://gitlab.com/g/sub/r". Null when the remote is on another host
 * @param {string} url
 * @param {string} host such as github.com or gitlab.com
 */
export function remotePath(url, host) {
  const escaped = host.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`^(?:[\\w+.-]+:\\/\\/)?(?:[^@/]+@)?${escaped}(?::\\d+)?[:/](.+?)(?:\\.git)?\\/?$`, "i");
  const match = url.trim().match(pattern);
  return match ? match[1].toLowerCase() : null;
}

/**
 * The service's Datadog pattern. It is the settings' own, else the repository's name followed by -*
 * @param {string} repo
 * @param {Record<string, string>} services
 */
export function servicePattern(repo, services) {
  const own = services[repo];
  return typeof own === "string" && own.trim() ? own.trim() : `${repo}-*`;
}

/**
 * Datadog's live tail for one service in one environment. It streams, so it never shows a fixed window of past minutes.
 * The from and to dates only fill the first page. live=true and the sliding refresh keep it streaming
 * @param {string} site such as app.datadoghq.com or app.datadoghq.eu
 * @param {string} environment the `env` tag
 * @param {string} pattern the `service` tag, such as storefront-*
 * @param {number} now ms
 */
export function datadogUrl(site, environment, pattern, now) {
  const query = encodeURIComponent(`env:${environment} service:${pattern}`);
  return `https://${site}/logs/livetail?query=${query}&cols=host%2Cservice&messageDisplay=inline&refresh_mode=sliding`
    + `&storage=driveline&stream_sort=desc&viz=stream&from_ts=${now - LIVE_TAIL_SEED_MS}&to_ts=${now}&live=true`;
}

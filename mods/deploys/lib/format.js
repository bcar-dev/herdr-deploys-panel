const SECOND_MS = 1000;
export const MINUTE_MS = 60_000;
const MINUTES = Object.freeze({ HOUR: 60, DAY: 1440 });
/** The words a time takes. Each unit has an article for "a day" and "an hour" */
const Unit = Object.freeze({
  DAY: Object.freeze({ name: "day", article: "a", minutes: MINUTES.DAY }),
  HOUR: Object.freeze({ name: "hour", article: "an", minutes: MINUTES.HOUR }),
  MINUTE: Object.freeze({ name: "minute", article: "a", minutes: 1 }),
});
const NOW = "now";
/** The window and the button's tooltip in words. Each `{name}` is filled in with `fill` */
const Words = Object.freeze({
  LAST_ONE: "the last {unit}",
  LAST_MANY: "the last {count} {unit}s",
  ONE_DEPLOY: "1 deploy",
  DEPLOYS: "{count} deploys",
  NOTHING: "Nothing deployed in {window}",
  SUMMARY: "{deploys} in {window}: {lines}",
  LINE: "{repo} to {environment}",
});

/**
 * The template with each `{name}` filled in from the values. A name with no value stays as written
 * @param {string} template
 * @param {Record<string, string>} values
 */
export function fill(template, values) {
  return template.replace(/\{(\w+)\}/g, (match, key) => (Object.hasOwn(values, key) ? values[key] : match));
}

/**
 * The largest unit that divides a number of minutes, and how many of it there are
 * @param {number} minutes
 */
function wholeUnit(minutes) {
  const unit = [Unit.DAY, Unit.HOUR].find((one) => minutes % one.minutes === 0) ?? Unit.MINUTE;
  return { unit, count: minutes / unit.minutes };
}

/**
 * A length rounded up so it never shows 0, such as "40s", "5m" or "2h"
 * @param {number} ms
 */
export function short(ms) {
  const seconds = Math.ceil(ms / SECOND_MS);
  const minutes = Math.ceil(seconds / 60);
  if (seconds < 60) return `${seconds}s`;
  return minutes < MINUTES.HOUR ? `${minutes}m` : `${Math.round(minutes / MINUTES.HOUR)}h`;
}

/**
 * The time since a date, such as "now", "12m", "5h" or "2d"
 * @param {string} at
 * @param {number} now
 */
export function age(at, now) {
  const minutes = Math.floor((now - Date.parse(at)) / MINUTE_MS);
  if (!(minutes >= 1)) return NOW;
  if (minutes < MINUTES.HOUR) return `${minutes}m`;
  return minutes < MINUTES.DAY ? `${Math.floor(minutes / MINUTES.HOUR)}h` : `${Math.floor(minutes / MINUTES.DAY)}d`;
}

/**
 * How long a deploy stays listed, in words, such as "an hour", "90 minutes", "2 hours" or "a day"
 * @param {number} minutes
 */
export function lasting(minutes) {
  const { unit, count } = wholeUnit(minutes);
  return count === 1 ? `${unit.article} ${unit.name}` : `${count} ${unit.name}s`;
}

/**
 * The window in words, such as "the last hour", "the last 90 minutes", "the last 2 hours" or "the last day"
 * @param {number} minutes
 */
export function span(minutes) {
  const { unit, count } = wholeUnit(minutes);
  return fill(count === 1 ? Words.LAST_ONE : Words.LAST_MANY, { count: String(count), unit: unit.name });
}

/**
 * The middle value of the positive ones, or null when there is none
 * @param {number[]} values
 */
export function median(values) {
  const sorted = values.filter((value) => value > 0).sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : null;
}

/**
 * The button's tooltip
 * @param {Deploy[]} deploys
 * @param {number} windowMinutes
 */
export function tooltip(deploys, windowMinutes) {
  const window = span(windowMinutes);
  if (!deploys.length) return fill(Words.NOTHING, { window });
  const lines = deploys.map((deploy) => fill(Words.LINE, { repo: deploy.repo, environment: deploy.environment }));
  const count = deploys.length === 1 ? Words.ONE_DEPLOY : fill(Words.DEPLOYS, { count: String(deploys.length) });
  return fill(Words.SUMMARY, { deploys: count, window, lines: lines.join(", ") });
}

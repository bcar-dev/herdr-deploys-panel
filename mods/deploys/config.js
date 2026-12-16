/** The mod's folder under Herdr's home, which addresses its icons and popups. Rename it with the folder */
export const MOD = "deploys";
/** The button block's id, unless its props name another */
export const DEFAULT_BLOCK = "deploys-button";
/** The side panel's id, a child of the layout's "panel-body" stack */
export const SLOT = "deploys";
export const NAME = "Deploys";

/** The icons in icons/, by name. Most are Lucide's */
export const Icon = Object.freeze({
  BOT: "bot",
  CHECK: "check",
  CIRCLE: "circle",
  CIRCLE_DASHED: "circle-dashed",
  CIRCLE_X: "circle-x",
  DISPLAY: "display",
  GIT_MERGE: "git-merge",
  GIT_PULL_REQUEST: "git-pull-request",
  LINK: "link",
  PASSED: "passed",
  PROGRESS: "progress",
  REFRESH: "refresh-cw",
  ROCKET: "rocket",
  ROCKET_BODY: "rocket-body",
  ROCKET_CORE: "rocket-core",
  ROCKET_FLAME: "rocket-flame",
  SCROLL_TEXT: "scroll-text",
  TRIANGLE_ALERT: "triangle-alert",
  WORKFLOW: "workflow",
});

/** @param {string} name an icon in icons/ */
export function icon(name) {
  return `mods/${MOD}/icons/${name}.svg`;
}

export const REFRESH_MS = 60_000;
/** How often the list is read while a post-merge pipeline runs, or one is starting for a merge of a moment ago */
export const FAST_REFRESH_MS = 15_000;
export const TICK_MS = 5_000;
export const GH_TIMEOUT_MS = 30_000;
/** A clone, a fetch or a new worktree of a large repository takes longer than a question to GitHub */
export const CLONE_TIMEOUT_MS = 600_000;
export const DURATION_TTL_MS = 30 * 60_000;
export const OWNERS_TTL_MS = 24 * 60 * 60_000;
/**
 * How long what never changes about a merged request is kept, such as whether your commit is in it. It is longer than
 * the longest window anyone sets
 */
export const MERGED_TTL_MS = 2 * 24 * 60 * 60_000;

export const Text = Object.freeze({ CAPTION: 11, SMALL: 12, BAR: 12.5, BODY: 13 });
export const Space = Object.freeze({ XXS: 2, XS: 4, S: 6, M: 8, L: 12, XL: 16 });
export const Radius = Object.freeze({ CHIP: 5, ROW: 6, CONTROL: 7, CARD: 8, BOX: 10 });
export const Size = Object.freeze({
  BAND: 35, BAR_PADDING: 9, CONTROL: 28, BAR_ICON: 19.2, ICON: 14, MARK: 12, EMPTY_ICON: 20, PIP: 8, PIP_RING: 2,
  LIST_HEADER: 40, ROW: 48, AGE: 30, LIST_PADDING: 6, MENU_WIDTH: 230, MENU_ROW: 30, HEADER: 42, ICON_BUTTON: 26,
  SECTION: 26,
});

/** The fixed colors, each with a variant for dark themes and one darkened to 3:1 on a light background */
export const Palette = Object.freeze({
  FAILED: Object.freeze({ dark: "#ef5350", light: "#c62828" }),
  PASSED: Object.freeze({ dark: "#30d158", light: "#1f8f43" }),
  /** A merge whose deploy job has not run, in GitLab's blue for a merged merge request */
  MERGED: Object.freeze({ dark: "#428fdc", light: "#1f75cb" }),
  WARNING: Object.freeze({ dark: "#ffd60a", light: "#9a7600" }),
  /** The top-bar count, Night Owl's lime */
  COUNT: Object.freeze({ dark: "#addb67", light: "#5f8c00" }),
  /** The top-bar rocket's flame, red with a yellow core */
  FLAME: Object.freeze({ dark: "#ff5a36", light: "#d93a1f" }),
  FLAME_CORE: Object.freeze({ dark: "#ffd60a", light: "#e0a800" }),
});

/**
 * The rocket's halo while something is deployed in the window. It is one faint disc per pixel past the icon's edge,
 * white nearest it, then yellow, orange and red outermost. Their tints add up into a glow that fades in and out every
 * 5 s
 */
export const Halo = Object.freeze({
  COLORS: /** @type {readonly Color[]} */ (Object.freeze(["#ffffff", "#ffd60a", "#ff9f0a", "#ff6b2c", "#ff3b30"])),
  ALPHA: "1a",
  /** The icon's visible size, which the discs ring. A Lucide icon draws in 20 of its 24 units */
  CORE: 16,
  PULSE: Object.freeze({ from: 0, to: 1, period: 5_000 }),
});

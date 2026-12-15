import { div, svg } from "gpui-kit";
import { Icon, Palette, Size, icon } from "../config.js";
import { themed } from "../lib/color.js";
import { fill, short } from "../lib/format.js";
import { Run, UNDER_WAY } from "../lib/model.js";

/**
 * The fixed color of each finished run. A run under way takes the theme's accent, and any other the muted color
 * @type {Lookup<ThemedColor>}
 */
const RUN_COLORS = Object.freeze({
  [Run.FAILED]: Palette.FAILED, [Run.PASSED]: Palette.PASSED, [Run.MERGED]: Palette.MERGED,
});
/** What a row says of its pipeline. `{left}` is filled in with `fill` */
const Words = Object.freeze({
  FAILED: "Failed",
  DEPLOYED: "Deployed",
  MERGED: "Merged",
  NO_PIPELINE: "No pipeline",
  STARTING: "Starting",
  DEPLOYING: "Deploying",
  LEFT: "{left} left",
  AGENT: "Starting an agent",
});
/**
 * The icon and words of each finished run, and of a merge with no pipeline
 * @type {Lookup<{ icon: string, words: string }>}
 */
const FINISHED = Object.freeze({
  [Run.FAILED]: Object.freeze({ icon: Icon.CIRCLE_X, words: Words.FAILED }),
  [Run.PASSED]: Object.freeze({ icon: Icon.PASSED, words: Words.DEPLOYED }),
  [Run.MERGED]: Object.freeze({ icon: Icon.GIT_MERGE, words: Words.MERGED }),
  [Run.NONE]: Object.freeze({ icon: Icon.CIRCLE_DASHED, words: Words.NO_PIPELINE }),
});

/**
 * An icon drawn in one color
 * @param {string} name
 * @param {number} size
 * @param {Color} color
 */
export function glyph(name, size, color) {
  return svg(icon(name)).size(size).flex_none().text_color(color);
}

/**
 * A service's mark. It is a filled dot for production, which is the end of the line, and a ring for the others
 * @param {Color} color
 * @param {boolean} filled
 * @param {number} [size]
 */
export function pip(color, filled, size = Size.PIP) {
  const dot = div().size(size).flex_none().rounded_full();
  return filled ? dot.bg(color) : dot.border(Size.PIP_RING).border_color(color);
}

/**
 * @param {string} run
 * @param {Theme} theme
 * @return {Color}
 */
export function runColor(run, theme) {
  if (UNDER_WAY.includes(run)) return theme.accent;
  return themed(RUN_COLORS[run], theme.background) ?? theme.muted;
}

/**
 * The words of a run under way. A run with a known length says how long it has left
 * @param {{ run: string, left: number | null }} state
 */
function underWayWords(state) {
  if (state.run === Run.PENDING) return Words.STARTING;
  return state.left ? fill(Words.LEFT, { left: short(state.left) }) : Words.DEPLOYING;
}

/**
 * The pipeline's icon and words for a row. A run under way shows the progress mark, which stands still, since nothing
 * in the panel turns
 * @param {{ run: string, left: number | null }} state
 * @param {Theme} theme
 */
export function runMark(state, theme) {
  const color = runColor(state.run, theme);
  if (UNDER_WAY.includes(state.run)) {
    return { icon: glyph(Icon.PROGRESS, Size.MARK, color), words: underWayWords(state), color };
  }
  const finished = FINISHED[state.run];
  return { icon: glyph(finished.icon, Size.MARK, color), words: finished.words, color };
}

/**
 * The mark of a row whose agent is starting, in place of its pipeline
 * @param {Theme} theme
 */
export function agentMark(theme) {
  return { icon: glyph(Icon.PROGRESS, Size.MARK, theme.accent), words: Words.AGENT, color: theme.accent };
}

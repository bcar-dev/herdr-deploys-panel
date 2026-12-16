import { div } from "gpui-kit";
import { Icon, Palette } from "../config.js";
import { themed } from "../lib/color.js";
import { ElementId } from "./ids.js";

/** A reload shows for at least this long, so a quick one is still seen */
export const RELOAD_MIN_MS = 600;
/** How long the check or the warning shows once a reload ends */
export const RESULT_MS = 700;

export const Phase = Object.freeze({ IDLE: "idle", BUSY: "busy", DONE: "done", FAILED: "failed" });

/**
 * The colors of the end of a reload, whatever the theme
 * @type {Lookup<ThemedColor>}
 */
const RESULT_COLORS = Object.freeze({ [Phase.DONE]: Palette.PASSED, [Phase.FAILED]: Palette.WARNING });
/**
 * The icon of each phase that has one of its own. The button shows its arrows at rest and while busy
 * @type {Lookup<string>}
 */
const PHASE_ICONS = Object.freeze({ [Phase.DONE]: Icon.CHECK, [Phase.FAILED]: Icon.TRIANGLE_ALERT });
/** The halo's rings, one pixel apart around the button and fading outward. The halo breathes every 1.2 s */
const HALO_ALPHAS = Object.freeze(["66", "40", "26", "14"]);
const BREATH = Object.freeze({ from: 0.15, to: 1, period: 1200 });
const BORDER = 1;
const RGB_LENGTH = "#rrggbb".length;

/** A reload the user asked for, and the phase its button shows */
export class Reloading {
  /** @type {string} */
  phase = Phase.IDLE;
  /** @private */
  run = 0;

  /**
   * Runs a reload the user asked for, and its look. A reload asked while one runs is dropped
   * @param {() => Promise<unknown>} work
   * @param {() => boolean} failed whether the read failed, asked once the work ends
   * @param {Context} context
   */
  start(work, failed, context) {
    if (this.phase === Phase.BUSY) return;
    const run = ++this.run;
    const startedAt = Date.now();
    this.phase = Phase.BUSY;
    context.notify();
    context.spawn(async (/** @type {Context} */ later) => {
      const ok = await work().then(() => !failed(), () => false);
      const left = startedAt + RELOAD_MIN_MS - Date.now();
      const finish = (/** @type {Context} */ now) => this.finish(run, ok, now);
      if (left > 0) later.timer.after(left, finish);
      else finish(later);
    });
  }

  /**
   * Shows how the reload ended, then the arrows again, unless another reload started since. No reload starts while one
   * runs, so the run that ends is the last one started
   * @param {number} run
   * @param {boolean} ok
   * @param {Context} context
   * @private
   */
  finish(run, ok, context) {
    this.phase = ok ? Phase.DONE : Phase.FAILED;
    context.notify();
    context.timer.after(RESULT_MS, (after) => {
      if (this.run !== run) return;
      this.phase = Phase.IDLE;
      after.notify();
    });
  }
}

/**
 * The color a phase gives the ring and the glyph. Null at rest
 * @param {Theme} theme
 * @param {string} phase
 */
export function phaseColor(theme, phase) {
  if (phase === Phase.BUSY) return theme.accent;
  return themed(RESULT_COLORS[phase], theme.background);
}

/**
 * The halo around a reload button of `size` while a reload runs. A child sits inside the button's border, so each ring
 * reaches out past it
 * @param {Color} color
 * @param {number} size
 */
function halo(color, size) {
  const solid = color.slice(0, RGB_LENGTH);
  return div()
    .id(ElementId.RELOAD_HALO)
    .absolute()
    .top(0)
    .left(0)
    .size_full()
    .loop("opacity", BREATH)
    .children(HALO_ALPHAS.map((alpha, nth) => div()
      .absolute()
      .top(-(nth + 1 + BORDER))
      .left(-(nth + 1 + BORDER))
      .size(size + 2 * (nth + 1))
      .rounded_full()
      .border_1()
      .border_color(/** @type {Color} */ (`${solid}${alpha}`))));
}

/**
 * A round button of `size` in a 1 px ring, that centers its glyph. The header's buttons share it
 * @param {string} id
 * @param {number} size
 * @param {Color} ring
 */
export function ringButton(id, size, ring) {
  return div()
    .id(id)
    .relative()
    .size(size)
    .flex_none()
    .flex()
    .items_center()
    .justify_center()
    .rounded_full()
    .cursor_pointer()
    .border_1()
    .border_color(ring);
}

/**
 * The reload button, without its handlers or tooltip, which the panel adds. It is a round, ringed button whose arrows
 * light up under the pointer and breathe while a reload runs
 * @param {Theme} theme
 * @param {{ id: string, phase: string, hovered: boolean, size: number,
 *   glyph: (name: string, color: Color) => any }} button
 */
export function reloadButton(theme, { id, phase, hovered, size, glyph }) {
  const color = phaseColor(theme, phase);
  return ringButton(id, size, color ?? theme.border)
    .when(phase === Phase.BUSY && Boolean(color), (element) => element.child(halo(/** @type {Color} */ (color), size)))
    .child(glyph(PHASE_ICONS[phase] ?? Icon.REFRESH, color ?? (hovered ? theme.foreground : theme.muted)));
}

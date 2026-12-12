import { div, svg } from "gpui-kit";
import { Halo, Icon, Palette, Size, icon } from "../config.js";
import { themed } from "../lib/color.js";

/** The flame's pulse while a deploy runs */
const PULSE = Object.freeze({ from: 0.45, to: 1, period: 1200 });
/** How bright the flame is while the panel is hidden. The button brightens when it shows */
const DIM = 0.7;
/** How bright the rocket's body is while the panel is hidden. It is nearly white, and white when the panel shows */
const BODY_DIM = 0.85;
const OPACITY = "opacity";

/**
 * One layer of the rocket, on top of the others
 * @param {string} name
 */
function layer(name) {
  return svg(icon(name)).absolute().top(0).left(0).size(Size.BAR_ICON);
}

/**
 * The flame, red with a yellow core. It pulses while a deploy runs
 * @param {Theme} theme
 * @param {boolean} shown
 * @param {boolean} running
 */
function flame(theme, shown, running) {
  return div()
    .absolute()
    .top(0)
    .left(0)
    .size(Size.BAR_ICON)
    .opacity(shown ? 1 : DIM)
    .when(running, (element) => element.loop(OPACITY, PULSE))
    .child(layer(Icon.ROCKET_FLAME).text_color(/** @type {Color} */ (themed(Palette.FLAME, theme.background))))
    .child(layer(Icon.ROCKET_CORE).text_color(/** @type {Color} */ (themed(Palette.FLAME_CORE, theme.background))));
}

/**
 * The halo while a deploy runs. The discs center on the icon, and ring its visible 16 px, not its box
 */
function halo() {
  const inset = (Size.BAR_ICON - Halo.CORE) / 2;
  return div()
    .absolute()
    .inset_0()
    .loop(OPACITY, Halo.PULSE)
    .children(Halo.COLORS.map((color, nth) => div()
      .absolute()
      .top(inset - (nth + 1))
      .left(inset - (nth + 1))
      .size(Halo.CORE + 2 * (nth + 1))
      .rounded_full()
      .bg(/** @type {Color} */ (`${color}${Halo.ALPHA}`))));
}

/**
 * The rocket, white with a red and yellow flame. It is three layers of one Lucide icon, so each keeps its color
 * whatever the theme. It brightens while the panel shows. While a deploy runs, the flame pulses and the rocket glows.
 * It is 19.2 px, since a Lucide icon draws in 20 of its 24 units, so it shows 16 px, the size of Herdr's top-bar icons
 * @param {Theme} theme
 * @param {{ shown: boolean, running: boolean }} state `running` is true while a deploy's pipeline runs, or is about to
 */
export function logo(theme, { shown, running }) {
  return div()
    .relative()
    .size(Size.BAR_ICON)
    .flex_none()
    .when(running, (element) => element.child(halo()))
    .child(layer(Icon.ROCKET_BODY).text_color(theme.foreground).opacity(shown ? 1 : BODY_DIM))
    .child(flame(theme, shown, running));
}

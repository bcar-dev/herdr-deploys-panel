import { div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { Icon, NAME, Palette, Size, Space } from "../config.js";
import { themed } from "../lib/color.js";
import { fill } from "../lib/format.js";
import * as store from "../store.js";
import { ElementId } from "./ids.js";
import { glyph } from "./look.js";
import { reloadButton } from "./reload.js";

const LEFT = "left";
/** The key that reloads while the panel has the keyboard, as its tooltip shows it */
export const RELOAD_CAP = "R";
/** The header's tooltips */
const Tips = Object.freeze({ ERROR: "Last read failed: {error}", RELOAD: "Reload" });
const Inset = Object.freeze({ LEFT: 8, RIGHT: 14, HOME: 8 });

/**
 * The panel's header. It has the mod's name, a warning when the last read failed, the display options and the reload
 * button
 */
export class Header {
  /** Whether the pointer is on the reload button, which brightens its arrows */
  reloadHovered = false;

  /**
   * @param {import("./hints.js").Hints} hints the panel's tooltips
   * @param {import("./reload.js").Reloading} reloading
   * @param {(context: Context) => void} reloadNow
   * @param {import("./options.js").WindowOptions} options
   */
  constructor(hints, reloading, reloadNow, options) {
    this.hints = hints;
    this.reloading = reloading;
    this.reloadNow = reloadNow;
    this.options = options;
  }

  /**
   * @param {Theme} theme
   * @param {number} windowMinutes the window the list shows, for the display options' card
   */
  render(theme, windowMinutes) {
    const current = store.data();
    return h_flex()
      .h(Size.HEADER)
      .flex_none()
      .pl(Inset.LEFT)
      .pr(Inset.RIGHT)
      .gap(Space.M)
      .items_center()
      .border_b(1)
      .border_color(theme.border)
      .child(this.home(theme))
      .child(div().flex_1())
      .when(Boolean(current?.error && current.deploys.length),
        (element) => element.child(this.errorMark(theme, /** @type {string} */ (current?.error))))
      .child(this.options.render(theme, windowMinutes))
      .child(this.reloadControl(theme));
  }

  /**
   * @param {Theme} theme
   * @private
   */
  home(theme) {
    return h_flex()
      .h(Size.CONTROL)
      .px(Inset.HOME)
      .gap(Space.S)
      .flex_none()
      .items_center()
      .font_semibold()
      .child(glyph(Icon.ROCKET, Size.ICON, theme.foreground))
      .child(NAME);
  }

  /**
   * A warning that the last read failed, while the list still shows the merges read before
   * @param {Theme} theme
   * @param {string} error
   * @private
   */
  errorMark(theme, error) {
    const warning = /** @type {Color} */ (themed(Palette.WARNING, theme.background));
    return this.hints.on(theme, h_flex()
      .id(ElementId.ERROR)
      .flex_none()
      .child(glyph(Icon.TRIANGLE_ALERT, Size.ICON, warning)), ElementId.ERROR, fill(Tips.ERROR, { error }));
  }

  /**
   * The reload button, with its tooltip and the key that reloads
   * @param {Theme} theme
   * @private
   */
  reloadControl(theme) {
    const button = reloadButton(theme, {
      id: ElementId.RELOAD,
      phase: this.reloading.phase,
      hovered: this.reloadHovered,
      size: Size.ICON_BUTTON,
      glyph: (name, color) => glyph(name, Size.ICON, color),
    })
      .on_mouse_down(LEFT, (_event, context) => {
        this.hints.press(context);
        context.stop_propagation();
      })
      .on_click((_event, context) => this.reloadNow(context));
    return this.hints.on(theme, button, ElementId.RELOAD, Tips.RELOAD, {
      caps: [RELOAD_CAP],
      hover: (hovered, context) => {
        if (this.reloadHovered === hovered) return;
        this.reloadHovered = hovered;
        context.notify();
      },
    });
  }
}

import { div } from "gpui-kit";
import { Popup } from "gpui-base";
import { fill } from "../lib/format.js";
import { ElementId } from "./ids.js";
import { tooltip } from "./tooltip.js";

export const TOOLTIP_DELAY_MS = 1000;
/** How long a top-bar button's tooltip waits. It shows on the background's color, as Herdr's own tooltips do */
export const BAR_TOOLTIP_DELAY_MS = 750;
/** For this long after a tooltip hides, the next shows at once */
const TOOLTIP_WARM_MS = 500;
const LEFT = "left";
const ANCHOR = "top_center";

/**
 * @typedef {{ caps?: string[], hover?: (hovered: boolean, context: Context) => void }} HintOptions
 */

/** The tooltips of one view's controls, with the one that shows and the one that waits for the pointer to rest */
export class Hints {
  /**
   * @param {{ delay?: number, onBar?: boolean }} [options] `delay` is how long the first tooltip waits for the pointer
   *   to rest, in milliseconds. `onBar` is for a top-bar button's tooltips, on the background's color and after
   *   BAR_TOOLTIP_DELAY_MS
   */
  constructor({ onBar = false, delay = onBar ? BAR_TOOLTIP_DELAY_MS : TOOLTIP_DELAY_MS } = {}) {
    /** @private */
    this.delay = delay;
    /** @private */
    this.onBar = onBar;
  }

  /** The control whose tooltip shows @type {string | null} */
  shown = null;
  /** The control whose tooltip waits for the pointer to rest @private @type {{ id: string } | null} */
  waiting = null;
  /** Until this time, a control's tooltip shows as soon as the pointer is on it @private */
  noDelayUntil = 0;
  /** @private @type {string | null} */
  hovered = null;
  /** The control pressed, whose tooltip stays hidden until the pointer leaves it @private @type {string | null} */
  pressed = null;
  /** The controls given a tooltip in the current render @private @type {Set<string>} */
  drawn = new Set();

  /** Call at the start of a render */
  begin() { this.drawn = new Set(); }

  /**
   * Call at the end of a render. A control removed while the pointer was on it gets no leave event, so its tooltip is
   * removed here
   */
  end() {
    if (this.shown && !this.drawn.has(this.shown)) this.shown = null;
    if (this.waiting && !this.drawn.has(this.waiting.id)) this.waiting = null;
  }

  /**
   * Gives a control its tooltip and returns the control. The tooltip hangs from an anchor laid over the control, out of
   * the layout's flow, so the control keeps its place and size. A popup wrapped around the control would take room in
   * the layout. The control needs an id. A control takes one hover handler and the tooltip uses it, so the tooltip's
   * handler calls `hover` for the control's own use. A control that stops its presses from reaching the bar calls
   * `press(context)` from its own press handler
   * @param {Theme} theme
   * @param {NativeElement} control
   * @param {string} id unique among the tooltips drawn
   * @param {string} label
   * @param {HintOptions} [options]
   */
  on(theme, control, id, label, { caps = [], hover } = {}) {
    this.drawn.add(id);
    const hinted = control
      .on_mouse_down(LEFT, (_event, context) => this.pressControl(id, context))
      .on_mouse_move((_event, context) => this.moved(id, context))
      .on_hover((hovered, context) => {
        hover?.(hovered, context);
        if (hovered) this.hovered = id;
        else this.left(id, context);
      });
    const anchor = Popup.new(fill(ElementId.HINT, { id }), div().size_full())
      .absolute()
      .top(0)
      .left(0)
      .size_full()
      .anchor(ANCHOR)
      .when(this.shown === id && label !== "",
        (element) => element.content(tooltip(theme, { label, caps, onBar: this.onBar })));
    return hinted.relative().child(anchor);
  }

  /**
   * Hides the tooltip on a press, for a control whose own press handler stops the press before the tooltip's sees it
   * @param {Context} context
   */
  press(context) {
    if (this.hovered) this.pressControl(this.hovered, context);
  }

  /**
   * Shows a control's tooltip when the pointer moves on it. The tooltip shows at once while another shows or has just
   * hidden. Otherwise it shows once the pointer rests on the control without leaving it
   * @param {string} id
   * @param {Context} context
   * @private
   */
  moved(id, context) {
    if (this.pressed === id || this.shown === id || this.waiting?.id === id) return;
    if (this.shown || Date.now() < this.noDelayUntil) {
      this.show(id, context);
      return;
    }
    const visit = { id };
    this.waiting = visit;
    context.timer.after(this.delay, (later) => {
      if (this.waiting === visit) this.show(id, later);
    });
  }

  /**
   * @param {string} id
   * @param {Context} context
   * @private
   */
  show(id, context) {
    this.waiting = null;
    this.shown = id;
    context.notify();
  }

  /**
   * Hides a control's tooltip when the pointer leaves it. For a moment, the next tooltip then shows at once
   * @param {string} id
   * @param {Context} context
   * @private
   */
  left(id, context) {
    if (this.hovered === id) this.hovered = null;
    if (this.pressed === id) this.pressed = null;
    if (this.waiting?.id === id) this.waiting = null;
    if (this.shown !== id) return;
    this.shown = null;
    this.noDelayUntil = Date.now() + TOOLTIP_WARM_MS;
    context.notify();
  }

  /**
   * @param {string} id
   * @param {Context} context
   * @private
   */
  pressControl(id, context) {
    this.pressed = id;
    this.waiting = null;
    this.noDelayUntil = 0;
    if (this.shown) { this.shown = null; context.notify(); }
  }
}

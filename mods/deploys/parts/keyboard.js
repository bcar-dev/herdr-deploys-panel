import { focused, run } from "herdr";

/** Long enough that a pointer only crossing the panel takes no key from the terminal */
export const HOVER_FOCUS_MS = 150;
const FOCUS_PANE = "pane.focus";

/** Gives the panel the keyboard while the pointer rests on it, and gives it back when the pointer leaves */
export class Keyboard {
  /** @private @type {object | null} a new visit is a new object, so the timer of an earlier one leaves it alone */
  visit = null;

  /**
   * @param {any} handle the panel's focus handle
   * @param {() => boolean} busy whether a popup of the panel is open, which keeps the keyboard where it is
   */
  constructor(handle, busy) {
    /** @private */
    this.handle = handle;
    /** @private */
    this.busy = busy;
  }

  /**
   * @param {boolean} hovered
   * @param {Context} context
   */
  hover(hovered, context) {
    this.visit = hovered ? {} : null;
    const { visit } = this;
    if (!visit) {
      this.giveBack();
      return;
    }
    context.timer.after(HOVER_FOCUS_MS, () => {
      if (this.visit === visit && !this.busy()) this.handle.focus();
    });
  }

  /** @private */
  giveBack() {
    if (this.busy() || !this.handle.is_focused()) return;
    const { pane = null, terminal = null } = focused() ?? {};
    if (pane) run(FOCUS_PANE, { pane });
    else if (terminal) run(FOCUS_PANE, { terminal });
  }
}

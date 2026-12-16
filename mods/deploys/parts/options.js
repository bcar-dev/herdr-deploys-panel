import { div } from "gpui-kit";
import { h_flex, Popover, Slider, SliderIndicator, SliderState, SliderThumb, SliderTrack, v_flex } from "gpui-base";
import { Icon, Size, Space, Text } from "../config.js";
import { MINUTE_MS, lasting, short } from "../lib/format.js";
import * as store from "../store.js";
import { ElementId } from "./ids.js";
import { glyph } from "./look.js";
import { ringButton } from "./reload.js";
import { popupCard } from "./tooltip.js";

/** The windows the slider offers, in minutes. Each is about twice the last, so the ticks read as a log scale */
export const WINDOWS = Object.freeze([30, 60, 120, 180, 360, 720, 1440]);
/** The keys that open the options while the panel has the keyboard, as the tooltip shows them */
export const OPTIONS_CAPS = Object.freeze(["⇧", "V"]);
const Words = Object.freeze({ TIP: "Show display options", WINDOW: "Window" });
const ANCHOR = "top_right";
/** The card's measures, in pixels. Each tick's label is LABEL wide, and the groove runs from the first's middle */
const Look = Object.freeze({ WIDTH: 248, LABEL: 28, TRACK: 20, GROOVE: 4, THUMB: 12, TICK: 4 });

/**
 * The tick nearest a window, on the log scale the ticks follow
 * @param {number} minutes
 */
export function nearestTick(minutes) {
  const distance = (/** @type {number} */ tick) => Math.abs(Math.log(WINDOWS[tick] / minutes));
  return WINDOWS.reduce((best, _minutes, tick) => (distance(tick) < distance(best) ? tick : best), 0);
}

/**
 * The header's display options: a round button that opens a card with the window's slider. Moving the slider changes
 * the window of every list at once. Letting it go on a wider window reads the merges again, since those read before
 * cover only the narrower one
 */
export class WindowOptions {
  /** Whether the card shows */
  open = false;
  /** Whether the pointer is on the button, which brightens its glyph */
  hovered = false;
  /** The stop the card last opened on or the slider last moved to @private @type {number | null} */
  chosen = null;
  /** The window when the slider started moving, until it is let go @private @type {number | null} */
  from = null;

  /**
   * The slider's state needs Herdr, so the panel makes the options as Herdr starts the view
   * @param {import("./hints.js").Hints} hints the panel's tooltips
   * @param {() => number} windowOf the window the list shows, in minutes. It reads the settings, so the options ask it
   *   only on an event: once as the card opens and once as the slider starts moving
   * @param {(context: Context) => void} reload reads the merges again
   */
  constructor(hints, windowOf, reload) {
    this.hints = hints;
    this.windowOf = windowOf;
    this.slider = SliderState.new({ min: 0, max: WINDOWS.length - 1, step: 1 });
    this.slider.on("change", (tick) => this.choose(Number(tick)));
    this.slider.on("release", (_tick, context) => {
      const { from } = this;
      this.from = null;
      if (from !== null && WINDOWS[this.chosen] > from) reload(context);
    });
  }

  /**
   * Keeps the window of a stop the slider reaches, which draws every block again. The slider says where it is on every
   * pixel of a drag, so only a new stop does anything
   * @param {number} tick
   * @private
   */
  choose(tick) {
    if (tick === this.chosen) return;
    this.chosen = tick;
    this.from ??= this.windowOf();
    store.chooseWindow(WINDOWS[tick]);
  }

  /**
   * Opens or closes the card. It opens on the window the list shows, which another panel may have changed
   * @param {boolean} open
   * @param {Context} context
   */
  setOpen(open, context) {
    if (open) {
      this.chosen = nearestTick(this.windowOf());
      this.slider.set_value(this.chosen);
    }
    this.open = open;
    context.notify();
  }

  /** @param {Context} context */
  toggle(context) {
    this.setOpen(!this.open, context);
  }

  /**
   * The button, with its tooltip, and the card while it is open. The tooltip hides while the card shows
   * @param {Theme} theme
   * @param {number} windowMinutes the window the list shows
   */
  render(theme, windowMinutes) {
    const button = ringButton(ElementId.OPTIONS, Size.ICON_BUTTON, theme.border)
      .child(glyph(Icon.DISPLAY, Size.ICON, this.hovered || this.open ? theme.foreground : theme.muted));
    const trigger = this.hints.on(theme, button, ElementId.OPTIONS, this.open ? "" : Words.TIP, {
      caps: [...OPTIONS_CAPS],
      hover: (hovered, context) => {
        if (this.hovered === hovered) return;
        this.hovered = hovered;
        context.notify();
      },
    });
    return Popover.new(ElementId.WINDOW)
      .open(this.open)
      .on_open_change((open, context) => this.setOpen(open, context))
      .anchor(ANCHOR)
      .trigger(trigger)
      .when(this.open, (element) => element.content(this.card(theme, windowMinutes)));
  }

  /**
   * The card: the window in words, the slider, and a tick with its label under each stop
   * @param {Theme} theme
   * @param {number} windowMinutes
   * @private
   */
  card(theme, windowMinutes) {
    const tick = Number(this.slider.value());
    return popupCard(theme, v_flex()
      .w(Look.WIDTH)
      .p(Space.L)
      .gap(Space.S)
      .child(h_flex()
        .justify_between()
        .items_center()
        .child(div().text_color(theme.muted).child(Words.WINDOW))
        .child(div().font_semibold().child(lasting(windowMinutes))))
      .child(this.track(theme))
      .child(h_flex()
        .justify_between()
        .children(WINDOWS.map((minutes, nth) => this.tick(theme, minutes, nth === tick)))));
  }

  /**
   * The slider. The groove is inset by half a label on each side, so each stop sits over its label's middle. The fill
   * and the thumb drawn here stand on the stop of the slider's value. They move when a new stop's window is chosen,
   * which draws every block again
   * @param {Theme} theme
   * @private
   */
  track(theme) {
    // shortcut: the shell's SliderThumb follows the pointer between steps, so it has no size and only takes the drag;
    // draw the shell's thumb and range_style fill once it snaps them to the step.
    const { slider } = this;
    const at = /** @type {`${number}%`} */ (`${(Number(slider.value()) * 100) / (WINDOWS.length - 1)}%`);
    return Slider.new(slider)
      .child(SliderTrack.new(slider)
        .flex()
        .items_center()
        .h(Look.TRACK)
        .w_full()
        .px(Look.LABEL / 2)
        .cursor_pointer()
        .child(SliderIndicator.new(slider)
          .relative()
          .w_full()
          .h(Look.GROOVE)
          .rounded_full()
          .bg(theme.border)
          .child(div()
            .absolute()
            .top(0)
            .left(0)
            .h_full()
            .w(at)
            .rounded_full()
            .bg(theme.accent))
          .child(div()
            .absolute()
            .top(-(Look.THUMB - Look.GROOVE) / 2)
            .left(at)
            .ml(-Look.THUMB / 2)
            .size(Look.THUMB)
            .rounded_full()
            .bg(theme.foreground))
          .child(SliderThumb.new(slider).size(0))));
  }

  /**
   * A stop's tick and label, bright for the stop the slider is on
   * @param {Theme} theme
   * @param {number} minutes
   * @param {boolean} current
   * @private
   */
  tick(theme, minutes, current) {
    return v_flex()
      .w(Look.LABEL)
      .gap(Space.XXS)
      .items_center()
      .text_size(Text.CAPTION)
      .text_color(current ? theme.foreground : theme.dim)
      .child(div().w(1).h(Look.TICK).bg(current ? theme.foreground : theme.border))
      .child(short(minutes * MINUTE_MS));
  }
}

import { v_flex } from "gpui-base";
import { Text } from "../config.js";
import { readSettings } from "../lib/settings.js";
import * as store from "../store.js";
import { Header } from "./header.js";
import { Hints } from "./hints.js";
import { ElementId } from "./ids.js";
import { DeployList } from "./list.js";
import { Reloading } from "./reload.js";

const CLEAR = "#00000000";
/**
 * The radius of the layout sheet's outer corners, which are the side panel's right corners. A bare panel rounds its
 * edge to match, so the accent edge of focus follows the corner and is not cut by it
 */
const SHEET_CORNER = 11;
const LEFT = "left";
/** The key that reloads while the panel has the keyboard, without modifiers */
const RELOAD_KEY = "r";

/**
 * Whether a key was pressed with a modifier. A key event that lists no modifiers counts as a plain key
 * @param {any} event
 */
function modified(event) {
  const { control, alt, platform, shift } = event.modifiers ?? {};
  return Boolean(control || alt || platform || shift);
}

/**
 * The side panel. It is a header with the mod's name and a reload button, then the deploys, newest first. R reloads
 * while the panel has the keyboard
 */
export class DeployPanel {
  /**
   * @param {{ bare?: boolean }} panelProps `bare` is for a panel the layout sheet frames
   * @param {Context} context the view's, which makes the panel's keyboard focus
   * @param {() => Record<string, unknown>} settingsOf the button block's props, where the settings are
   */
  constructor(panelProps, context, settingsOf) {
    this.bare = Boolean(panelProps?.bare);
    this.focus = context?.focus_handle?.() ?? null;
    this.settingsOf = settingsOf;
    this.hints = new Hints();
    this.reloading = new Reloading();
    this.header = new Header(this.hints, this.reloading, (later) => this.reloadNow(later));
  }

  /**
   * A reload the user asked for, with the button's look while it runs
   * @param {Context} context
   */
  reloadNow(context) {
    this.reloading.start(() => store.refresh(readSettings(this.settingsOf()), true), () => Boolean(store.data()?.error),
      context);
  }

  /**
   * @param {any} event
   * @param {Context} context
   */
  keyDown(event, context) {
    if (event.key !== RELOAD_KEY || modified(event)) return;
    context.stop_propagation();
    this.reloadNow(context);
  }

  /**
   * The panel has a clear 1 px edge that turns accent while the panel has the keyboard, so its header lines up to the
   * pixel with the other side panels' headers
   * @param {Theme} theme
   */
  render(theme) {
    this.hints.begin();
    const header = this.header.render(theme);
    const list = new DeployList({ settings: this.settingsOf(), embedded: true, hints: this.hints }).render(theme);
    this.hints.end();
    return v_flex()
      .id(ElementId.PANEL)
      .min_w_0()
      .overflow_hidden()
      .when(Boolean(this.focus), (element) => element
        .track_focus(this.focus)
        .on_mouse_down(LEFT, () => this.focus.focus()))
      .on_key_down((/** @type {any} */ event, /** @type {Context} */ context) => this.keyDown(event, context))
      .size_full()
      .border_1()
      .border_color(this.bare ? CLEAR : theme.border)
      .when(this.bare, (element) => element.rounded_r(SHEET_CORNER))
      .when(Boolean(this.focus), (element) => element.focus((style) => style.border_color(theme.accent)))
      .text_size(Text.BODY)
      .text_color(theme.foreground)
      .when(!this.bare, (element) => element.bg(theme.background))
      .child(header)
      .child(list);
  }
}

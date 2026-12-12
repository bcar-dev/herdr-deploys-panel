import { div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { props, run, settings } from "herdr";
import { DEFAULT_BLOCK, Palette, Radius, Size, Space, Text } from "../config.js";
import * as dock from "../dock.js";
import { themed } from "../lib/color.js";
import { fill, tooltip } from "../lib/format.js";
import { UNDER_WAY } from "../lib/model.js";
import { pipeline, recent } from "../lib/pipeline.js";
import { readSettings } from "../lib/settings.js";
import * as store from "../store.js";
import { Hints } from "./hints.js";
import { ElementId } from "./ids.js";
import { logo } from "./logo.js";

const LEFT = "left";
const RESIZE = "layout.resize";
/** The button's tooltip after a read fails */
const FAILED_TIP = "Deploys: {error}";

/**
 * The button block's props. `width` sets the button's width, so the top bar's buttons can share one size. `block` names
 * the button's block, when it is not the default
 * @return {{ width?: unknown, block?: string, part?: string } & Record<string, unknown>}
 */
function buttonProps() {
  return /** @type {any} */ (props() ?? {});
}

/**
 * The top-bar button. It is a rocket whose flame pulses while a post-merge pipeline runs, then, in lime, how many pull
 * and merge requests you shipped in the window. A click shows the side panel that lists them, or hides it when it
 * shows. The count is lime whatever the pipelines do
 */
export class DeployButton {
  /** The width last asked of the button's block */
  blockWidth = 0;
  hints = new Hints({ onBar: true });

  constructor() {
    dock.register();
  }

  /**
   * Sets the block's width to the button's, in the window's pixels before zoom
   * @param {number} width window pixels
   */
  fitBlock(width) {
    const px = width / (Number(settings().zoom) || 1);
    if (px === this.blockWidth) return;
    this.blockWidth = px;
    run(RESIZE, { id: buttonProps().block ?? DEFAULT_BLOCK, px });
  }

  /** The settings as the block's props give them, for the popups */
  rawSettings() {
    const { part: _part, block: _block, ...rest } = buttonProps();
    return rest;
  }

  /**
   * What the button shows, from the deploys in the window
   * @param {DeploySettings} config
   */
  state(config) {
    const current = store.data();
    const now = Date.now();
    const deploys = recent(current?.deploys ?? [], config.windowMinutes, now);
    const running = deploys.some((deploy) => UNDER_WAY.includes(pipeline(deploy, store.durationsFor(deploy), now).run));
    const tip = current?.error ? fill(FAILED_TIP, { error: current.error }) : tooltip(deploys, config.windowMinutes);
    return { count: deploys.length, running, tip };
  }

  /** @param {Theme} theme */
  render(theme) {
    this.hints.begin();
    const button = this.button(theme);
    this.hints.end();
    return h_flex()
      .size_full()
      .items_end()
      .bg(theme.chrome)
      .child(h_flex()
        .h(Size.BAND)
        .items_center()
        .child(button));
  }

  /**
   * The button with its tooltip. A set width centers the icon and count, with no side padding to squeeze them. The bar
   * around the button drags the window, so the button keeps its presses from the bar
   * @param {Theme} theme
   * @private
   */
  button(theme) {
    const { count, running, tip } = this.state(readSettings(this.rawSettings()));
    const shown = dock.isShown();
    const width = Number(buttonProps().width);
    return this.hints.on(theme, h_flex()
      .id(ElementId.BUTTON)
      .h(Size.CONTROL)
      .px(width > 0 ? 0 : Size.BAR_PADDING)
      .gap(Space.XS + 1)
      .flex_none()
      .items_center()
      .when(width > 0, (element) => element.w(width).justify_center())
      .rounded(Radius.CONTROL)
      .text_size(Text.BAR)
      .text_color(shown ? theme.foreground : theme.muted)
      .bg(shown ? theme.selected : theme.chrome)
      .hover((style) => style.bg(theme.hover))
      .on_mouse_down(LEFT, (_event, context) => {
        this.hints.press(context);
        context.stop_propagation();
      })
      .on_click(() => dock.toggle())
      .on_size_change((size) => this.fitBlock(size.width))
      .child(logo(theme, { shown, running }))
      .when(count > 0, (element) => element.child(div()
        .font_semibold()
        .text_color(/** @type {Color} */ (themed(Palette.COUNT, theme.background)))
        .child(String(count)))), ElementId.BUTTON, tip);
  }
}

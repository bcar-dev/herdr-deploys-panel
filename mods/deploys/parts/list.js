import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { closeOverlay } from "herdr";
import { Size, Space, Text } from "../config.js";
import { fill, span as spanOf } from "../lib/format.js";
import { recent } from "../lib/pipeline.js";
import { readSettings } from "../lib/settings.js";
import { tints } from "../lib/tints.js";
import * as store from "../store.js";
import { empty } from "./empty.js";
import { Hints } from "./hints.js";
import { ElementId } from "./ids.js";
import { DeployRows } from "./row.js";

/** The list's heading, and the popup's hint */
const ListWords = Object.freeze({
  HEADING: "Deployed in {window}",
  POPUP_HINT: "Click a row for its live logs",
});

/**
 * The list of recent deploys, newest first, in the side panel or in a popup opened from the palette. A click on a row
 * opens the service's live logs in Datadog for that environment, and a right click offers the pull request and the
 * pipeline too. A click on a failed pipeline's "Failed" starts an agent that fixes it
 */
export class DeployList {
  /**
   * @param {{ settings?: Record<string, unknown>, overlay?: string, embedded?: boolean, hints?: Hints }} listProps
   *   `embedded` is for the side panel, which draws no popup background and a section line for a header. `hints` are
   *   the side panel's tooltips, which it times across its header and rows
   */
  constructor(listProps) {
    this.hints = listProps.hints ?? new Hints();
    this.ownsHints = !listProps.hints;
    this.settings = readSettings(listProps.settings ?? {});
    this.overlay = listProps.overlay ?? null;
    this.embedded = Boolean(listProps.embedded);
    this.rows = new DeployRows(this.settings, this.hints, this.overlay, () => this.close());
  }

  close() {
    if (this.overlay) closeOverlay(this.overlay);
  }

  /** @param {Theme} theme */
  render(theme) {
    if (this.ownsHints) this.hints.begin();
    const drawn = this.draw(theme);
    if (this.ownsHints) this.hints.end();
    return drawn;
  }

  /**
   * @param {Theme} theme
   * @private
   */
  draw(theme) {
    const now = Date.now();
    const current = store.data();
    const deploys = recent(current?.deploys ?? [], this.settings.windowMinutes, now);
    const span = spanOf(this.settings.windowMinutes);
    const root = v_flex()
      .id(ElementId.LIST)
      .w_full()
      .min_w_0()
      .flex_1()
      .min_h(0)
      .when(!this.embedded, (element) => element.bg(theme.popover))
      .text_size(Text.BODY)
      .text_color(theme.foreground);
    if (!deploys.length) return root.child(empty(theme, this.settings, span, current?.error ?? null));
    const colors = tints(deploys.map((deploy) => deploy.repo));
    return root
      .child(this.embedded ? this.section(theme, span, deploys.length) : this.header(theme, span))
      .child(v_flex()
        .id(ElementId.ROWS)
        .flex_1()
        .min_h(0)
        .min_w_0()
        .overflow_y_scrollbar()
        .p(Size.LIST_PADDING)
        .children(deploys.map((deploy) => this.rows.row(theme, deploy, /** @type {Color} */ (colors.get(deploy.repo)),
          now))));
  }

  /**
   * The side panel's heading, a section line with the count
   * @param {Theme} theme
   * @param {string} span
   * @param {number} count
   * @private
   */
  section(theme, span, count) {
    return h_flex()
      .h(Size.SECTION)
      .flex_none()
      .mt(Space.S)
      .px(Space.L + Space.XS)
      .gap(Space.S)
      .items_center()
      .font_medium()
      .text_color(theme.muted)
      .child(div().min_w_0().truncate().child(fill(ListWords.HEADING, { window: span })))
      .child(div().flex_none().text_color(theme.dim).child(String(count)));
  }

  /**
   * The popup's header, with a hint that a click opens the live logs
   * @param {Theme} theme
   * @param {string} span
   * @private
   */
  header(theme, span) {
    return h_flex()
      .h(Size.LIST_HEADER)
      .flex_none()
      .px(Space.L)
      .gap(Space.M)
      .items_center()
      .border_b(1)
      .border_color(theme.border)
      .child(div().font_semibold().child(fill(ListWords.HEADING, { window: span })))
      .child(div().flex_1())
      .child(div().text_size(Text.SMALL).text_color(theme.dim).child(ListWords.POPUP_HINT));
  }
}

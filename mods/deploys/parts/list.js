import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { closeOverlay } from "herdr";
import { Size, Space, Text } from "../config.js";
import { fill, span as spanOf } from "../lib/format.js";
import { Run, byEnvironment } from "../lib/model.js";
import { pipeline, recent } from "../lib/pipeline.js";
import { readSettings } from "../lib/settings.js";
import { tints } from "../lib/tints.js";
import * as store from "../store.js";
import { empty } from "./empty.js";
import { Hints } from "./hints.js";
import { ElementId } from "./ids.js";
import { runColor } from "./look.js";
import { DeployRows } from "./row.js";

/** The list's heading, its count of failed pipelines, and the popup's hint */
const ListWords = Object.freeze({
  HEADING: "Deployed in {window}",
  FAILED: "{count} failed",
  POPUP_HINT: "Click a row for its live logs",
});

/**
 * A heading's line, its label cut short and then its count
 * @param {Theme} theme
 * @param {string} label
 * @param {number} count
 */
function heading(theme, label, count) {
  return h_flex()
    .h(Size.SECTION)
    .flex_none()
    .gap(Space.S)
    .items_center()
    .child(div().min_w_0().truncate().child(label))
    .child(div().flex_none().text_color(theme.dim).child(String(count)));
}

/**
 * The list of recent deploys, in the side panel or in a popup opened from the palette. Each environment has a section,
 * production's first, and its deploys are newest first. A click on a row opens the service's live logs in Datadog for
 * that environment, and a right click offers the pull request and the pipeline too. A click on a failed pipeline's
 * "Failed" starts an agent that fixes it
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
    const failed = deploys.filter((deploy) => pipeline(deploy, {}, now).run === Run.FAILED).length;
    const colors = tints(deploys.map((deploy) => deploy.repo));
    return root
      .child(this.embedded ? this.section(theme, span, deploys.length, failed)
        : this.header(theme, span, failed))
      .child(v_flex()
        .id(ElementId.ROWS)
        .flex_1()
        .min_h(0)
        .min_w_0()
        .overflow_y_scrollbar()
        .p(Size.LIST_PADDING)
        .children(byEnvironment(this.settings, deploys).flatMap((group, nth) => [
          this.environment(theme, group, nth === 0),
          ...group.deploys.map((deploy) => this.rows.row(theme, deploy,
            /** @type {Color} */ (colors.get(deploy.repo)), now)),
        ])));
  }

  /**
   * An environment's heading over its deploys, with their count. Production's is bright, and the others' muted
   * @param {Theme} theme
   * @param {DeployGroup} group
   * @param {boolean} first whether it is the list's first, which needs no room above it
   * @private
   */
  environment(theme, { name, final, deploys }, first) {
    return heading(theme, name.toUpperCase(), deploys.length)
      .when(!first, (element) => element.mt(Space.L))
      .px(Space.M)
      .text_size(Text.CAPTION)
      .font_semibold()
      .text_color(final ? theme.foreground : theme.muted);
  }

  /**
   * How many pipelines failed, in red, since a failed one can be below the fold
   * @param {Theme} theme
   * @param {number} failed
   * @private
   */
  failures(theme, failed) {
    return div()
      .flex_none()
      .text_color(runColor(Run.FAILED, theme))
      .child(fill(ListWords.FAILED, { count: String(failed) }));
  }

  /**
   * The side panel's heading, a section line with the count, and how many failed
   * @param {Theme} theme
   * @param {string} span
   * @param {number} count
   * @param {number} failed
   * @private
   */
  section(theme, span, count, failed) {
    return heading(theme, fill(ListWords.HEADING, { window: span }), count)
      .mt(Space.S)
      .px(Space.L + Space.XS)
      .font_medium()
      .text_color(theme.muted)
      .when(failed > 0, (element) => element.child(this.failures(theme, failed)));
  }

  /**
   * The popup's header, with how many failed and a hint that a click opens the live logs
   * @param {Theme} theme
   * @param {string} span
   * @param {number} failed
   * @private
   */
  header(theme, span, failed) {
    return h_flex()
      .h(Size.LIST_HEADER)
      .flex_none()
      .px(Space.L)
      .gap(Space.M)
      .items_center()
      .border_b(1)
      .border_color(theme.border)
      .child(div().font_semibold().child(fill(ListWords.HEADING, { window: span })))
      .when(failed > 0, (element) => element.child(this.failures(theme, failed)))
      .child(div().flex_1())
      .child(div().text_size(Text.SMALL).text_color(theme.dim).child(ListWords.POPUP_HINT));
  }
}

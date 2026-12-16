import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";

/** The tooltip's measures, in pixels */
const Look = Object.freeze({
  GAP: 6, LINE_HEIGHT: 26, PADDING_X: 9, PADDING_Y: 5, LINE_GAP: 2, MAX_WIDTH: 300, RADIUS: 8, TEXT: 12,
  CAPS_LEAD: 5, CAPS_GAP: 4, CAP_SIZE: 20, CAP_PADDING: 5, CAP_RADIUS: 5, CAP_TEXT: 11,
});
const LINE_BREAK = "\n";

/**
 * A key, drawn in a tooltip or in a text that names it
 * @param {Theme} theme
 * @param {string} key
 */
export function keycap(theme, key) {
  return div()
    .min_w(Look.CAP_SIZE)
    .h(Look.CAP_SIZE)
    .px(Look.CAP_PADDING)
    .flex_none()
    .flex()
    .items_center()
    .justify_center()
    .rounded(Look.CAP_RADIUS)
    .border_1()
    .border_color(theme.border)
    .bg(theme.raised)
    .text_size(Look.CAP_TEXT)
    .text_color(theme.muted)
    .child(key);
}

/**
 * One line, with the keys at its end. A longer text wraps
 * @param {Theme} theme
 * @param {string} label
 * @param {string[]} caps
 */
function lineBox(theme, label, caps) {
  return h_flex()
    .min_h(Look.LINE_HEIGHT)
    .gap(Look.CAPS_GAP)
    .items_center()
    .child(div().min_w_0().child(label))
    .when(caps.length > 0, (element) => element.child(h_flex()
      .flex_none()
      .pl(Look.CAPS_LEAD - Look.CAPS_GAP)
      .gap(Look.CAPS_GAP)
      .children(caps.map((key) => keycap(theme, key)))));
}

/** @param {string[]} lines */
function linesBox(lines) {
  return v_flex()
    .py(Look.PADDING_Y)
    .gap(Look.LINE_GAP)
    .children(lines.map((line) => div().child(line)));
}

/**
 * A card that pops up below its control, around `box`: rounded, bordered, shadowed, with 12 px text in the foreground
 * color. The gap above belongs to the card, since the popup pins the card's top to the control's bottom
 * @param {Theme} theme
 * @param {NativeElement} box
 * @param {Color} [bg]
 */
export function popupCard(theme, box, bg = theme.popover) {
  return div()
    .pt(Look.GAP)
    .child(box
      .rounded(Look.RADIUS)
      .bg(bg)
      .border_1()
      .border_color(theme.border)
      .shadow_md()
      .text_size(Look.TEXT)
      .text_color(theme.foreground));
}

/**
 * The tooltip's card, below its control. It has one line with its keys, or a line for each line of a longer text
 * @param {Theme} theme
 * @param {{ label: string, caps: string[], onBar: boolean }} tip `onBar` is for a top-bar button's tooltip, on the
 *   background's color
 */
export function tooltip(theme, { label, caps, onBar }) {
  const lines = label.split(LINE_BREAK);
  const box = lines.length === 1 ? lineBox(theme, label, caps) : linesBox(lines);
  return popupCard(theme, box.max_w(Look.MAX_WIDTH).px(Look.PADDING_X), onBar ? theme.background : theme.popover);
}

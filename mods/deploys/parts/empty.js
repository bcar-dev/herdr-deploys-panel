import { div } from "gpui-kit";
import { v_flex } from "gpui-base";
import { Icon, Size, Space, Text } from "../config.js";
import { fill } from "../lib/format.js";
import { glyph } from "./look.js";

/** What the list says with no deploy in the window, or when the read failed */
const EmptyWords = Object.freeze({
  UNREADABLE: "Can't read your deploys",
  NOTHING: "Nothing deployed in {window}",
  BRANCHES: "Your merges into {branches} show here.",
  AND: " and ",
});

/**
 * What the list shows with no deploy in the window. It names the branches that count, or the error of the last read
 * @param {Theme} theme
 * @param {DeploySettings} settings
 * @param {string} span the window in words
 * @param {string | null} error
 */
export function empty(theme, settings, span, error) {
  const branches = settings.environments.map((environment) => environment.branch).join(EmptyWords.AND);
  return v_flex()
    .size_full()
    .min_w_0()
    .px(Space.XL)
    .gap(Space.S)
    .items_center()
    .justify_center()
    .child(glyph(error ? Icon.CIRCLE_DASHED : Icon.ROCKET, Size.EMPTY_ICON, theme.dim))
    .child(div().w_full().text_center()
      .child(error ? EmptyWords.UNREADABLE : fill(EmptyWords.NOTHING, { window: span })))
    .child(div()
      .w_full()
      .text_size(Text.SMALL)
      .text_color(theme.muted)
      .text_center()
      .child(error ?? fill(EmptyWords.BRANCHES, { branches })));
}

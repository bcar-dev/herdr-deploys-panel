import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { openOverlay } from "herdr";
import { openPage } from "../actions.js";
import { MOD, Radius, Size, Space, Text } from "../config.js";
import { age, fill } from "../lib/format.js";
import { datadogUrl, reference, servicePattern } from "../lib/links.js";
import { Run, isFinal, siteOf } from "../lib/model.js";
import { pipeline } from "../lib/pipeline.js";
import * as store from "../store.js";
import { ElementId } from "./ids.js";
import { agentMark, pip, runMark } from "./look.js";
import { MENU_PART } from "./menu.js";

const LEFT = "left";
const RIGHT = "right";
const POPUP = "popup";
/** The menu's rows: its live logs, its pull request, its pipeline run and the link to copy */
const MENU_ROWS = 4;
/** The menu's top and bottom border, in pixels */
const MENU_BORDERS = 2;
/** A row's tooltip, which names the live logs' filter, and how to fix a failed pipeline */
const Tips = Object.freeze({
  LOGS: "Live logs: env:{environment} service:{service}",
  FIX: "Click Failed to start an agent that fixes the pipeline",
});
const LINE_BREAK = "\n";

/** The rows of the deploys list. Each opens the service's live logs, and its menu offers the rest */
export class DeployRows {
  /**
   * @param {DeploySettings} settings
   * @param {import("./hints.js").Hints} hints the list's tooltips
   * @param {string | null} overlay the popup the list is in, which its menu closes too
   * @param {() => void} close closes the list's popup, when it is in one
   */
  constructor(settings, hints, overlay, close) {
    this.settings = settings;
    this.hints = hints;
    this.overlay = overlay;
    this.close = close;
  }

  /** @param {Deploy} deploy */
  logsUrl(deploy) {
    return datadogUrl(this.settings.site, deploy.environment, servicePattern(deploy.repo, this.settings.services),
      Date.now());
  }

  /**
   * A deploy's row. Its first line is the service's pip and name, the environment, the pipeline and when it merged.
   * Its second line is the pull request
   * @param {Theme} theme
   * @param {Deploy} deploy
   * @param {Color} color the service's
   * @param {number} now
   */
  row(theme, deploy, color, now) {
    const state = pipeline(deploy, store.durationsFor(deploy), now);
    const starting = Boolean(store.work()[deploy.url]);
    const fixable = state.run === Run.FAILED && !starting;
    const id = fill(ElementId.ROW, { url: deploy.url });
    const row = v_flex()
      .id(id)
      .w_full()
      .min_w_0()
      .h(Size.ROW)
      .flex_none()
      .px(Space.M)
      .justify_center()
      .gap(Space.XXS)
      .rounded(Radius.ROW)
      .cursor_pointer()
      .hover((style) => style.bg(theme.hover))
      .on_click(() => { openPage(this.logsUrl(deploy)); this.close(); })
      .on_mouse_down(RIGHT, (_event, context) => {
        this.hints.press(context);
        context.stop_propagation();
        this.openMenu(deploy, state, fixable);
      })
      .child(this.topLine(theme, deploy, color, now, starting ? agentMark(theme) : runMark(state, theme), fixable))
      .child(this.pullLine(theme, deploy));
    return this.hints.on(theme, row, id, this.tip(deploy, fixable));
  }

  /**
   * @param {Theme} theme
   * @param {Deploy} deploy
   * @param {Color} color
   * @param {number} now
   * @param {{ icon: NativeElement, words: string, color: Color }} mark
   * @param {boolean} fixable
   * @private
   */
  topLine(theme, deploy, color, now, mark, fixable) {
    return h_flex()
      .w_full()
      .min_w_0()
      .gap(Space.S)
      .items_center()
      .child(pip(color, isFinal(this.settings, deploy.environment)))
      .child(div().min_w_0().truncate().font_semibold().child(deploy.repo))
      .child(this.environmentChip(theme, deploy))
      .child(div().flex_1())
      .child(this.runControl(theme, deploy, mark, fixable))
      .child(div()
        .flex_none()
        .w(Size.AGE)
        .whitespace_nowrap()
        .text_size(Text.SMALL)
        .text_color(theme.dim)
        .text_right()
        .child(age(deploy.mergedAt, now)));
  }

  /**
   * The environment's name. Production is filled, and the others are ringed
   * @param {Theme} theme
   * @param {Deploy} deploy
   * @private
   */
  environmentChip(theme, deploy) {
    const final = isFinal(this.settings, deploy.environment);
    return div()
      .flex_none()
      .px(Space.XS + 1)
      .rounded(Radius.CHIP)
      .text_size(Text.CAPTION)
      .when(final, (element) => element.bg(theme.selected).text_color(theme.foreground).font_semibold())
      .when(!final, (element) => element.border_1().border_color(theme.border).text_color(theme.muted))
      .child(deploy.environment);
  }

  /**
   * The pipeline's mark. On a failed pipeline, a click starts an agent that fixes it, and a press does not reach the
   * row, whose click opens the live logs
   * @param {Theme} theme
   * @param {Deploy} deploy
   * @param {{ icon: NativeElement, words: string, color: Color }} mark
   * @param {boolean} fixable
   * @private
   */
  runControl(theme, deploy, mark, fixable) {
    return h_flex()
      .id(fill(ElementId.RUN, { url: deploy.url }))
      .flex_none()
      .px(Space.XS)
      .gap(Space.XS)
      .items_center()
      .rounded(Radius.CHIP)
      .text_size(Text.SMALL)
      .text_color(mark.color)
      .when(fixable, (element) => element
        .cursor_pointer()
        .hover((style) => style.bg(theme.selected))
        .on_mouse_down(LEFT, (_event, context) => {
          this.hints.press(context);
          context.stop_propagation();
        })
        .on_click((_event, context) => {
          context.stop_propagation();
          store.askFix(deploy);
          this.close();
        }))
      .child(mark.icon)
      .child(mark.words);
  }

  /**
   * @param {Theme} theme
   * @param {Deploy} deploy
   * @private
   */
  pullLine(theme, deploy) {
    return h_flex()
      .w_full()
      .min_w_0()
      .pl(Size.PIP + Space.S)
      .gap(Space.XS)
      .text_size(Text.SMALL)
      .text_color(theme.muted)
      .child(div().flex_none().text_color(theme.dim).child(reference(deploy)))
      .child(div().flex_1().min_w_0().truncate().child(deploy.title));
  }

  /**
   * Opens a deploy's menu as a popup. It has a row more to start an agent on a failed pipeline, and one more for a
   * deploy job
   * @param {Deploy} deploy
   * @param {PipelineState} state
   * @param {boolean} fixable
   * @private
   */
  openMenu(deploy, state, fixable) {
    const rows = MENU_ROWS + Number(fixable) + Number(Boolean(deploy.job));
    openOverlay({ mod: MOD, kind: POPUP, width: Size.MENU_WIDTH,
      height: rows * Size.MENU_ROW + 2 * Space.XS + MENU_BORDERS,
      props: { part: MENU_PART, list: this.overlay, logs: this.logsUrl(deploy), pull: deploy.url, run: state.url,
        fix: fixable ? deploy : null, deploy: deploy.job ? deploy : null, site: siteOf(deploy) } });
  }

  /**
   * The row's tooltip, which names the live logs' filter
   * @param {Deploy} deploy
   * @param {boolean} fixable
   * @private
   */
  tip(deploy, fixable) {
    const logs = fill(Tips.LOGS, { environment: deploy.environment,
      service: servicePattern(deploy.repo, this.settings.services) });
    return fixable ? [logs, Tips.FIX].join(LINE_BREAK) : logs;
  }
}

import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { closeOverlay, notify } from "herdr";
import { openPage } from "../actions.js";
import { Icon, Radius, Size, Space, Text } from "../config.js";
import { Run, Site } from "../lib/model.js";
import { askDeploy, askFix } from "../store.js";
import { fill } from "../lib/format.js";
import { ElementId } from "./ids.js";
import { glyph, runColor } from "./look.js";

/** The `part` prop of a deploy's menu */
export const MENU_PART = "menu";
/** The menu's items, by the key their element's id ends with */
export const MenuKey = Object.freeze({
  FIX: "fix", DEPLOY: "deploy", LOGS: "logs", PULL: "pull", RUN: "run", COPY: "copy",
});
/** How long the note that the link was copied shows */
const COPIED_MS = 1500;
/** The menu's items, and the note that the link was copied */
const MenuWords = Object.freeze({
  FIX: "Fix with an agent",
  DEPLOY: "Run deploy job",
  LOGS: "Open live logs",
  MERGE_REQUEST: "Open merge request",
  PULL_REQUEST: "Open pull request",
  RUN: "Open pipeline run",
  NO_RUN: "No pipeline run",
  COPY: "Copy live logs link",
  COPIED: "Copied the live logs link",
});

/**
 * @typedef {{ id: string, name: string, label: string, act: ((context: Context) => void) | null, done?: boolean }}
 *   MenuItem `act` is null for an item that does nothing, which is drawn dimmed. `done` draws its icon green
 */

/**
 * A deploy's right-click menu. It opens its live logs, its pull request and its pipeline run, and copies the live logs'
 * link. On a failed pipeline, its first item starts an agent that fixes it. On a merge with a deploy job, an item plays
 * the job, or shows a green check once it ran
 */
export class DeployMenu {
  /**
   * @param {{ overlay?: string, list?: string, logs?: string, pull?: string, run?: string | null, site?: string,
   *   fix?: Deploy | null, deploy?: Deploy | null }} menuProps `fix` is the deploy, when its pipeline failed, and
   *   `deploy` the deploy, when it has a deploy job. `list` is the popup the list is in, which closes with the menu
   */
  constructor(menuProps) {
    this.props = menuProps;
  }

  /**
   * The item that plays the deploy job. It is a grey circle until the job ran, then a green check, and it plays only a
   * job that waits to be played
   * @return {MenuItem[]}
   */
  deployItem() {
    const { deploy } = this.props;
    const job = deploy?.job;
    if (!job) return [];
    const done = job.run === Run.PASSED;
    return [{ id: MenuKey.DEPLOY, name: done ? Icon.PASSED : Icon.CIRCLE, label: MenuWords.DEPLOY, done,
      act: job.playable ? () => askDeploy(/** @type {Deploy} */ (deploy)) : null }];
  }

  done() {
    if (this.props.overlay) closeOverlay(this.props.overlay);
    if (this.props.list) closeOverlay(this.props.list);
  }

  /** @return {MenuItem[]} */
  items() {
    const { logs, pull, run, site, fix } = this.props;
    return [
      ...(fix ? [{ id: MenuKey.FIX, name: Icon.BOT, label: MenuWords.FIX, act: () => askFix(fix) }] : []),
      ...this.deployItem(),
      { id: MenuKey.LOGS, name: Icon.SCROLL_TEXT, label: MenuWords.LOGS, act: () => openPage(logs) },
      { id: MenuKey.PULL, name: Icon.GIT_PULL_REQUEST,
        label: site === Site.GITLAB ? MenuWords.MERGE_REQUEST : MenuWords.PULL_REQUEST, act: () => openPage(pull) },
      { id: MenuKey.RUN, name: Icon.WORKFLOW, label: run ? MenuWords.RUN : MenuWords.NO_RUN,
        act: run ? () => openPage(run) : null },
      { id: MenuKey.COPY, name: Icon.LINK, label: MenuWords.COPY, act: (context) => {
        context.write_to_clipboard(logs ?? "");
        notify({ title: MenuWords.COPIED, timeout: COPIED_MS });
      } },
    ];
  }

  /**
   * @param {Theme} theme
   * @param {MenuItem} item
   */
  item(theme, item) {
    return h_flex()
      .id(fill(ElementId.MENU_ITEM, { item: item.id }))
      .h(Size.MENU_ROW)
      .flex_none()
      .px(Space.M)
      .gap(Space.M)
      .items_center()
      .rounded(Radius.ROW)
      .text_color(item.act ? theme.foreground : theme.dim)
      .when(Boolean(item.act), (element) => element
        .cursor_pointer()
        .hover((style) => style.bg(theme.hover))
        .on_click((_event, context) => { item.act?.(context); this.done(); }))
      .child(glyph(item.name, Size.ICON, item.done ? runColor(Run.PASSED, theme) : item.act ? theme.muted : theme.dim))
      .child(div().child(item.label));
  }

  /** @param {Theme} theme */
  render(theme) {
    return v_flex()
      .size_full()
      .p(Space.XS)
      .bg(theme.popover)
      .text_size(Text.BODY)
      .children(this.items().map((item) => this.item(theme, item)));
  }
}

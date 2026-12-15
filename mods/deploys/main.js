import { View } from "gpui-kit";
import { checking, layout, nextCommand, props, theme } from "herdr";
import { MOD, TICK_MS } from "./config.js";
import { fixPipeline, runDeployJob } from "./actions.js";
import { Ask } from "./lib/model.js";
import { findNode, readSettings } from "./lib/settings.js";
import { DeployButton } from "./parts/button.js";
import { DeployList } from "./parts/list.js";
import { DeployMenu } from "./parts/menu.js";
import { DeployPanel } from "./parts/panel.js";
import * as dock from "./dock.js";
import * as store from "./store.js";

/**
 * What a block of the mod draws, by its `part` prop. A block without one is the top-bar button, unless Herdr opened it
 * as a popup from the palette, which draws the list
 */
const Part = Object.freeze({ LIST: "list", PANEL: "panel", MENU: "menu" });
/** The commands the mod runs, as a key bound to "deploys.toggle" sends them */
const Command = Object.freeze({ TOGGLE: "toggle" });

/**
 * The settings of the layout's deploys button, for the list opened from the palette
 * @return {Record<string, unknown>}
 */
function blockSettings() {
  const button = findNode(layout(), (node) => node.content?.mod === MOD && !node.content.props?.part);
  const { part: _part, block: _block, ...settings } = button?.content?.props ?? {};
  return settings;
}

/**
 * The part a block draws, from its props
 * @param {Record<string, any>} partProps
 * @param {Context} context
 */
function partOf(partProps, context) {
  if (partProps.part === Part.LIST) return new DeployList(partProps);
  if (partProps.part === Part.PANEL) return new DeployPanel(partProps, context, blockSettings);
  if (partProps.part === Part.MENU) return new DeployMenu(partProps);
  if (partProps.overlay && !partProps.part) return new DeployList({ ...partProps, settings: blockSettings() });
  return new DeployButton();
}

/**
 * Reads the merges now, then whenever they are due
 * @param {DeployButton} button
 * @param {Context} context
 */
function keepFresh(button, context) {
  const refresh = () => store.refresh(readSettings(button.rawSettings()));
  context.spawn(async () => { await refresh(); });
  context.timer.every(TICK_MS, (ticked) => ticked.spawn(async () => { await refresh(); }));
}

/**
 * Runs the mod's commands. Each turn uses the context, where Herdr ends the loop once a newer build of the mod runs
 * @param {Context} context
 */
function answerCommands(context) {
  context.spawn(async (/** @type {Context} */ looping) => {
    for (;;) {
      if ((await nextCommand()) === Command.TOGGLE) dock.toggle();
      looping.notify();
    }
  });
}

/**
 * What you shipped in the last hour. It is the pull requests you were assigned to, or wrote a commit of, merged into a
 * deployed branch, with their post-merge pipeline and a link to the service's live logs in Datadog. Herdr runs one copy
 * of the mod per block, and the `part` prop says what each draws. Only the button reads GitHub and GitLab, and the
 * panel and popups draw what it read. The button also starts the agents a failed pipeline's click asks for, and plays
 * the deploy jobs the menu asks for, since a popup's tasks end as it closes
 */
export default class Deploys extends View {
  /** @type {DeployButton | DeployList | DeployMenu | DeployPanel} */ part;
  /** The last agent request this button took. Null in a block that is not the button, which takes none */
  /** @type {number | null} */ fixServedAt = null;

  /**
   * Draws the block's part. Under `herdr-app check`, which draws the mod once and ends, it starts no work that would
   * outlive the check
   * @param {unknown} _props
   * @param {Context} context
   */
  init(_props, context) {
    this.part = partOf(/** @type {Record<string, any>} */ (props() ?? {}), context);
    if (!(this.part instanceof DeployButton) || checking()) return;
    this.fixServedAt = store.lastFixAt();
    keepFresh(this.part, context);
    answerCommands(context);
  }

  /** @param {Context} context */
  render(context) {
    if (this.fixServedAt !== null) this.serveFixes(context);
    return this.part.render(/** @type {Theme} */ (theme()));
  }

  /**
   * Starts the agents and plays the deploy jobs asked for since the last drawing. A request changes the shared state,
   * which draws every block
   * @param {Context} context
   */
  serveFixes(context) {
    const button = /** @type {DeployButton} */ (this.part);
    for (const request of store.fixesAfter(/** @type {number} */ (this.fixServedAt))) {
      this.fixServedAt = request.at;
      const serve = request.action === Ask.DEPLOY ? runDeployJob : fixPipeline;
      context.spawn(async () => {
        if (store.claimFix(request.at)) await serve(request.deploy, readSettings(button.rawSettings()));
      });
    }
  }
}

import { layout, run, setShared, shared } from "herdr";
import { SLOT } from "./config.js";
import { findNode } from "./lib/settings.js";

/** The side panels Herdr lists by default, before any mod adds its own */
const DEFAULT_PANELS = Object.freeze(["files", "changes"]);
const PANEL = "panel";
const PANELS = "workspace.panels";
const STACK = "panel-body";
const Command = Object.freeze({ SELECT: "layout.select", SHOW: "layout.show", HIDE: "layout.hide" });

/** @param {string} id */
function byId(id) {
  return findNode(layout(), (node) => node.id === id);
}

/**
 * Whether the panel shows. The side panel's stack shows one child at a time, so this panel shows only when it is the
 * stack's active child and the side panel shows
 */
export function isShown() {
  const panel = byId(PANEL);
  return panel !== null && !panel.hidden && byId(STACK)?.active === SLOT;
}

/** Shows the panel. Any other panel in the stack hides */
export function show() {
  run(Command.SELECT, { stack: STACK, child: SLOT });
  run(Command.SHOW, { id: PANEL });
}

export function hide() {
  run(Command.HIDE, { id: PANEL });
}

export function toggle() {
  if (isShown()) hide();
  else show();
}

/** Adds the panel to the tab bar's list of side panels, which Herdr restores per space */
export function register() {
  const panels = /** @type {string[] | null} */ (shared(PANELS)) ?? DEFAULT_PANELS;
  if (!panels.includes(SLOT)) setShared(PANELS, [...panels, SLOT]);
}

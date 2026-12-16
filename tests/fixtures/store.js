import { setShared } from "herdr";
import { NOW } from "./merges.js";

/** The keys of the mod's shared state in Herdr, as the mod writes them */
export const StoreKey = Object.freeze({
  DATA: "deploys/data",
  FETCHING: "deploys/fetching",
  FIXES: "deploys/fixes",
  FIX_SERVED: "deploys/fix-served",
  WINDOW: "deploys/window",
  WORK: "deploys/busy",
  MINE: "deploys/mine",
  OWNERS: "deploys/owners",
  DURATIONS: "deploys/durations",
  GROUPS: "deploys/gitlab-groups",
  PANELS: "workspace.panels",
});

/**
 * Stores a read, as the refresh would after reading these merges
 * @param {Deploy[]} deploys
 * @param {Partial<DeployData>} [read]
 * @return {DeployData}
 */
export function storeRead(deploys, read = {}) {
  const data = { fetchedAt: NOW, login: "ana", deploys, error: null, ...read };
  setShared(StoreKey.DATA, data);
  return data;
}

/**
 * The layout with the top bar's deploys button, whose props hold the settings, and the side panel
 * @param {Record<string, unknown>} [props] the button's
 * @param {{ shown?: boolean, hidden?: boolean }} [panel] `shown` makes the deploys panel the stack's active child
 */
export function layoutWith(props = {}, { shown = false, hidden = false } = {}) {
  return {
    id: "root",
    children: [
      { id: "top-bar", children: [{ id: "deploys-button", content: { mod: "deploys", props } }] },
      { id: "panel", hidden, children: [{ id: "panel-body", active: shown ? "deploys" : "files" }] },
    ],
  };
}

/**
 * The ids of the mod's elements. GPUI keeps an element's hover and focus under its id, and a tooltip finds its control
 * by it, so each must be unique in a view. `fill` in lib/format.js fills each `{name}` slot
 */
export const ElementId = Object.freeze({
  /** The side panel, around its header and the list */
  PANEL: "deploys-panel",
  /** The header's warning that the last read failed */
  ERROR: "deploys-error",
  /** The header's reload button */
  RELOAD: "deploys-reload",
  /** The rings that breathe around the reload button while a reload runs */
  RELOAD_HALO: "reload-halo",
  /** The header's display options button, which opens the window's slider */
  OPTIONS: "deploys-options",
  /** The card under the display options button, with the window's slider */
  WINDOW: "deploys-window",
  /** The list of deploys, in the side panel or in a popup */
  LIST: "deploys-list",
  /** The list's scrolling rows */
  ROWS: "deploys-rows",
  /** The top bar's button, which shows or hides the panel */
  BUTTON: "deploys-button",
  /** A deploy's row, by its merge's page */
  ROW: "deploy-{url}",
  /** A row's pipeline mark, which starts an agent on a failed pipeline */
  RUN: "deploy-{url}-run",
  /** One item of a deploy's menu, by its key */
  MENU_ITEM: "deploy-menu-{item}",
  /** The anchor a control's tooltip pops up from */
  HINT: "{id}-hint",
});

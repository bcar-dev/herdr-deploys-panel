import { div } from "gpui-kit";
import { fill } from "../../mods/deploys/lib/format.js";

/**
 * Every element of a drawn tree, depth first, with what a popup shows
 * @param {any} node
 * @return {any[]}
 */
export function elements(node) {
  if (!node || typeof node !== "object" || !("$children" in node)) return [];
  return [node, ...node.$children.flatMap(elements), ...elements(node.$content)];
}

/**
 * The start that every id made from a template shares, up to the first slot `values` leaves open. Such as "deploy-"
 * for ElementId.ROW, or a row's "deploy-{url}-" once `values` gives its page
 * @param {string} template
 * @param {Record<string, string>} [values]
 */
export function idStart(template, values = {}) {
  const filled = fill(template, values);
  const slot = filled.indexOf("{");
  return slot < 0 ? filled : filled.slice(0, slot);
}

/**
 * Every element id in a drawn tree
 * @param {any} node
 * @return {string[]}
 */
export function ids(node) {
  return elements(node).map((element) => element.$id).filter(Boolean);
}

/**
 * The element with this id in a drawn tree. It fails the test when there is none
 * @param {any} node
 * @param {string} id
 */
export function byId(node, id) {
  const found = elements(node).find((element) => element.$id === id);
  if (!found) throw new Error(`no element ${id} in ${ids(node).join(", ")}`);
  return found;
}

/**
 * Every text a drawn tree shows, in the order it reads
 * @param {any} node
 * @return {string[]}
 */
export function texts(node) {
  if (!node || typeof node !== "object" || !("$children" in node)) return [];
  return [...node.$children.flatMap((/** @type {any} */ child) => (typeof child === "string" ? [child] : texts(child))),
    ...texts(node.$content)];
}

/**
 * The arguments of each call of a method on an element
 * @param {any} node
 * @param {string} method
 * @return {unknown[][]}
 */
export function calls(node, method) {
  return node.$calls.filter((/** @type {[string, unknown[]]} */ [name]) => name === method)
    .map((/** @type {[string, unknown[]]} */ [, values]) => values);
}

/**
 * The first argument of the last call of a method on an element, such as the color of its last `bg`
 * @param {any} node
 * @param {string} method
 */
export function last(node, method) {
  return calls(node, method).at(-1)?.[0];
}

/**
 * The style an element takes in a state, such as its look under the pointer from `hover`
 * @param {any} node
 * @param {string} state
 */
export function styled(node, state) {
  const style = div();
  /** @type {(style: any) => unknown} */ (last(node, state))(style);
  return style;
}

/**
 * Calls each of an element's handlers for an event, in the order they were given, as Herdr does
 * @param {any} node
 * @param {string} handler such as "on_click" or "on_mouse_down:left"
 * @param {unknown[]} values the event's arguments
 */
export function fire(node, handler, ...values) {
  const runs = node.$handlers[handler];
  if (!runs) throw new Error(`${node.$id ?? node.$kind} has no ${handler}`);
  for (const run of runs) run(...values);
}

/**
 * Whether an element answers an event
 * @param {any} node
 * @param {string} handler
 */
export function handles(node, handler) {
  return handler in node.$handlers;
}

/**
 * What a control's tooltip says, drawn as when the pointer rests on it
 * @param {{ shown: string | null }} hints the tooltips of the view that draws the control
 * @param {() => any} draw draws the view
 * @param {string} id the control's
 */
export function tipOf(hints, draw, id) {
  hints.shown = id;
  return texts(byId(draw(), id).$children.at(-1).$content);
}

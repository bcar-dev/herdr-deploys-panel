/**
 * The answers the stand-ins give when a test sets none. Each is a function, so a test can answer by the arguments, or
 * throw
 */
function defaults() {
  return {
    exec: async (/** @type {string} */ _command, /** @type {string[]} */ _args) => ({ code: 1, stdout: "",
      stderr: "not in tests" }),
    window: () => /** @type {{ platform: string, visible: boolean } | null} */ ({ platform: "darwin", visible: true }),
    layout: () => /** @type {any} */ ({ id: "root", children: [] }),
    props: () => /** @type {any} */ ({}),
    settings: () => /** @type {any} */ ({ zoom: 1 }),
    theme: () => /** @type {any} */ ({}),
    checking: () => true,
    nextCommand: async () => /** @type {string | null} */ (null),
    knownAgents: async () => /** @type {{ key: string, installed: boolean, run: string[] }[]} */ ([]),
    focused: () => /** @type {{ pane: string | null, terminal: string | null } | null} */ (null),
    panes: () => /** @type {{ cwd?: string }[]} */ ([]),
    spaces: () => /** @type {{ folder?: string, machine?: string }[]} */ ([]),
    readTextFile: async (/** @type {string} */ _path) => /** @type {string | null} */ (null),
  };
}

/**
 * What the `herdr` stand-ins answer. A test sets the answers it needs, and `reset` puts the defaults back
 * @type {ReturnType<typeof defaults>}
 */
export const stub = defaults();

/** @type {Map<string, unknown>} */
const values = new Map();

/**
 * What the mod asked of Herdr in a test: the notifications, the popups opened and closed, the commands it ran and the
 * programs it started
 * @type {{ notified: any[], opened: any[], closed: string[], ran: any[][], executed: [string, string[], any][] }}
 */
export const recorded = { notified: [], opened: [], closed: [], ran: [], executed: [] };

/** Empties the shared state and what was recorded, and puts the default answers back, between tests */
export function reset() {
  values.clear();
  for (const list of Object.values(recorded)) list.length = 0;
  Object.assign(stub, defaults());
}

/**
 * A stand-in for the `herdr` module's shared state, kept in memory
 * @param {string} key
 */
export function shared(key) {
  return values.get(key) ?? null;
}

/**
 * @param {string} key
 * @param {unknown} value
 */
export function setShared(key, value) {
  values.set(key, value);
  return null;
}

/** @param {any} notification */
export function notify(notification) {
  recorded.notified.push(notification);
}

/** @param {any} overlay */
export function openOverlay(overlay) {
  recorded.opened.push(overlay);
}

/** @param {string} id */
export function closeOverlay(id) {
  recorded.closed.push(id);
}

/** @param {unknown[]} args */
export function run(...args) {
  recorded.ran.push(args);
}

/**
 * Starts a program, as the stub answers. A stub that throws rejects, as Herdr does for a program it cannot start
 * @param {string} command
 * @param {string[]} args
 * @param {any} [options]
 */
export async function exec(command, args, options) {
  recorded.executed.push([command, args, options]);
  return stub.exec(command, args);
}

export const window = () => stub.window();
export const layout = () => stub.layout();
export const props = () => stub.props();
export const settings = () => stub.settings();
export const theme = () => stub.theme();
export const checking = () => stub.checking();
export const nextCommand = () => stub.nextCommand();
export const knownAgents = () => stub.knownAgents();
export const focused = () => stub.focused();
export const panes = () => stub.panes();
export const spaces = () => stub.spaces();
export const readTextFile = (/** @type {string} */ path) => stub.readTextFile(path);
export const appHome = () => "/herdr";
export const home = () => "/home/ana";

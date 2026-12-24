const realNow = Date.now;
let now = 0;

/** A clock the tests move. While it runs, Date.now reads it */
export const clock = {
  /** @param {number} [at] */
  start(at = 1_000_000) {
    now = at;
    Date.now = () => now;
  },
  stop() {
    Date.now = realNow;
  },
  /** @param {number} ms */
  advance(ms) {
    now += ms;
  },
};

/**
 * A stand-in for the context Herdr gives a view. It counts its notifications and stopped events, keeps what it spawns
 * and the timers set on it, and runs a timer once the test's clock reaches it
 */
export function fakeContext() {
  /** @type {any} */
  const context = {
    notified: 0,
    stopped: 0,
    /** @type {Promise<unknown>[]} */
    spawned: [],
    /** @type {{ at: number, run: (context: any) => void }[]} */
    timers: [],
    /** @type {{ ms: number, run: (context: any) => void }[]} */
    repeats: [],
    notify() { context.notified += 1; },
    stop_propagation() { context.stopped += 1; },
    /** @param {(context: any) => Promise<unknown>} work */
    spawn(work) { context.spawned.push(work(context)); },
    timer: {
      /** @param {number} ms @param {(context: any) => void} run */
      after(ms, run) { context.timers.push({ at: Date.now() + ms, run }); },
      /** @param {number} ms @param {(context: any) => void} run */
      every(ms, run) { context.repeats.push({ ms, run }); },
    },
    focus_handle() {
      return { focused: 0, focus() { this.focused += 1; }, is_focused() { return this.focused > 0; } };
    },
    /**
     * Moves the clock on and runs the timers it reached, the earliest first
     * @param {number} ms
     */
    wait(ms) {
      clock.advance(ms);
      for (;;) {
        const due = context.timers.filter((/** @type {{ at: number }} */ timer) => timer.at <= Date.now())
          .sort((/** @type {{ at: number }} */ a, /** @type {{ at: number }} */ b) => a.at - b.at)[0];
        if (!due) return;
        context.timers.splice(context.timers.indexOf(due), 1);
        due.run(context);
      }
    },
    /** Waits for everything spawned to end, the work spawned meanwhile too */
    async settle() {
      for (let nth = 0; nth < context.spawned.length; nth += 1) await context.spawned[nth];
    },
  };
  return context;
}

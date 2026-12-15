import { test } from "node:test";
import assert from "node:assert/strict";
import { Icon, Palette, Size, icon } from "../../mods/deploys/config.js";
import { Run } from "../../mods/deploys/lib/model.js";
import { agentMark, glyph, pip, runColor, runMark } from "../../mods/deploys/parts/look.js";
import { LIGHT_THEME, THEME } from "../fixtures/theme.js";
import { last } from "../fixtures/tree.js";

/**
 * A row's pipeline mark, with the icon it draws
 * @param {{ run: string, left: number | null }} state
 */
function markOf(state) {
  const mark = runMark(state, THEME);
  return { words: mark.words, color: mark.color, icon: /** @type {any} */ (mark.icon).$args[0] };
}

test("a glyph is one of the mod's icons, in one color", () => {
  const drawn = /** @type {any} */ (glyph(Icon.ROCKET, Size.ICON, THEME.accent));
  assert.deepEqual([drawn.$kind, drawn.$args[0]], ["svg", "mods/deploys/icons/rocket.svg"]);
  assert.deepEqual([last(drawn, "size"), last(drawn, "text_color")], [Size.ICON, THEME.accent]);
});

test("a service's mark is a filled dot for production and a ring for the others", () => {
  const filled = /** @type {any} */ (pip("#fb923c", true));
  assert.deepEqual([last(filled, "size"), last(filled, "bg"), last(filled, "border_color")], [Size.PIP, "#fb923c",
    undefined]);
  const ring = /** @type {any} */ (pip("#fb923c", false, 10));
  assert.deepEqual([last(ring, "size"), last(ring, "bg"), last(ring, "border_color")], [10, undefined, "#fb923c"]);
});

test("a run under way takes the accent, a finished one its fixed color, and a merge with none the muted color", () => {
  assert.equal(runColor(Run.RUNNING, THEME), THEME.accent);
  assert.equal(runColor(Run.PENDING, THEME), THEME.accent);
  assert.equal(runColor(Run.FAILED, THEME), Palette.FAILED.dark);
  assert.equal(runColor(Run.PASSED, LIGHT_THEME), Palette.PASSED.light);
  assert.equal(runColor(Run.NONE, THEME), THEME.muted);
});

test("a run under way says it is starting, how long it has left, or that it is deploying", () => {
  assert.deepEqual(markOf({ run: Run.PENDING, left: null }), { words: "Starting", color: THEME.accent,
    icon: icon(Icon.PROGRESS) });
  assert.equal(markOf({ run: Run.RUNNING, left: 4 * 60_000 + 1 }).words, "5m left");
  assert.equal(markOf({ run: Run.RUNNING, left: null }).words, "Deploying");
});

test("a finished run says it failed or deployed, and a merge with no pipeline says so", () => {
  assert.deepEqual(markOf({ run: Run.FAILED, left: null }), { words: "Failed", color: Palette.FAILED.dark,
    icon: icon(Icon.CIRCLE_X) });
  assert.deepEqual(markOf({ run: Run.PASSED, left: null }), { words: "Deployed", color: Palette.PASSED.dark,
    icon: icon(Icon.PASSED) });
  assert.deepEqual(markOf({ run: Run.MERGED, left: null }), { words: "Merged", color: Palette.MERGED.dark,
    icon: icon(Icon.GIT_MERGE) });
  assert.equal(runColor(Run.MERGED, LIGHT_THEME), Palette.MERGED.light);
  assert.deepEqual(markOf({ run: Run.NONE, left: null }), { words: "No pipeline", color: THEME.muted,
    icon: icon(Icon.CIRCLE_DASHED) });
});

test("a row whose agent is starting says so in the accent", () => {
  const mark = agentMark(THEME);
  assert.deepEqual([mark.words, mark.color, /** @type {any} */ (mark.icon).$args[0]],
    ["Starting an agent", THEME.accent, icon(Icon.PROGRESS)]);
});

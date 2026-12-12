import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const MOD = join(ROOT, "mods", "deploys");
const RECIPE = join(ROOT, "RECIPE.md");
const ENCODING = "utf8";
const NEWLINE = "\n";
const SOURCE_EXTENSION = ".js";

/**
 * Matches a constant that RECIPE.md names with its value. RECIPE.md describes the mod down to some of its constants,
 * and each one it names must exist with the value it gives. A constant is written `NAME = value`. A step of a scale is
 * written `Scale.STEP = value`, and its object has `STEP: value`
 */
const NAMED_CONSTANT = /`(\w+)(?:\.(\w+))? = ([^`]+)`/g;

/**
 * The text of every source file under a folder
 * @param {string} directory
 * @return {string[]}
 */
function sources(directory) {
  return readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) return sources(path);
      return entry.name.endsWith(SOURCE_EXTENSION) ? [readFileSync(path, ENCODING)] : [];
    });
}

test("the recipe names only constants the mod has, with the values it gives them", () => {
  const code = sources(MOD).join(NEWLINE);
  const named = [...readFileSync(RECIPE, ENCODING).matchAll(NAMED_CONSTANT)];
  assert.ok(named.length);
  const missing = named
    .filter(([, name, step, value]) => !code.includes(step ? `${step}: ${value}` : `${name} = ${value}`))
    .map(([written]) => written);
  assert.deepEqual(missing, []);
});

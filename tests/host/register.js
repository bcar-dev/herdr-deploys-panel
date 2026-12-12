import { registerHooks } from "node:module";

/**
 * The stand-ins beside this file for the modules Herdr gives a mod, so a test can load a part. The tests load this file
 * first, with node --import
 */
const STAND_INS = { "gpui-kit": "./gpui.js", "gpui-base": "./gpui.js", herdr: "./herdr.js" };

registerHooks({
  resolve(specifier, context, next) {
    const file = STAND_INS[specifier];
    return file ? { url: new URL(file, import.meta.url).href, shortCircuit: true } : next(specifier, context);
  },
});

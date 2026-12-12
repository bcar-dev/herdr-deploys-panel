/**
 * The tints that tell services apart. None is a bright red, amber, green or cyan, since those mean a pipeline's state
 * @type {readonly Color[]}
 */
const TINTS = Object.freeze(["#fb923c", "#a3e635", "#60a5fa", "#e879f9", "#e7e5e4", "#9333ea", "#f9a8d4", "#fef08a",
  "#b45309", "#4d7c0f", "#0d9488", "#6366f1", "#db2777", "#b91c1c", "#fed7aa"]);

/** The FNV-1a hash's starting value and prime */
const FNV = Object.freeze({ OFFSET: 0x811c9dc5, PRIME: 0x01000193 });

/**
 * The FNV-1a hash of a text, which is the same on every machine
 * @param {string} text
 */
function hash(text) {
  let value = /** @type {number} */ (FNV.OFFSET);
  for (const character of text) value = Math.imul(value ^ /** @type {number} */ (character.codePointAt(0)), FNV.PRIME);
  return value >>> 0;
}

/**
 * Each service's color. Its name is hashed onto the tints, and moves to the next free tint when another service has
 * it. So up to 15 services never share a color, and a service has the same color on every machine
 * @param {string[]} services
 * @return {Map<string, Color>}
 */
export function tints(services) {
  const colors = new Map();
  const used = new Set();
  for (const service of [...new Set(services)].sort()) {
    let at = hash(service.toLowerCase()) % TINTS.length;
    while (used.has(at) && used.size < TINTS.length) at = (at + 1) % TINTS.length;
    used.add(at);
    colors.set(service, TINTS[at]);
  }
  return colors;
}

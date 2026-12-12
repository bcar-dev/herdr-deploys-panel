/**
 * A dark theme with a color of its own for each name, so a test can tell which of the theme's colors a part drew with
 * @type {Theme}
 */
export const THEME = Object.freeze({
  accent: "#00d3fe", background: "#011627", border: "#1d3b53", chrome: "#010e1a", dim: "#5f7e97",
  foreground: "#d6deeb", hover: "#0b2942", muted: "#8badc1", popover: "#0b253a", raised: "#112f49",
  selected: "#234d70",
});

/**
 * The same theme on a light background
 * @type {Theme}
 */
export const LIGHT_THEME = Object.freeze({ ...THEME, background: "#fbfbfb", foreground: "#403f53" });

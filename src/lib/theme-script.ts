// Apart from theme.ts because the layout, which uses this, renders without React hooks.

export const THEME_KEY = "chess-analyzer:v1:theme";

/**
 * Runs in <head> before anything is drawn, so the page never flashes the wrong
 * colors. Dark unless the visitor has picked the light theme.
 */
export const THEME_SCRIPT = `(() => {
  let saved = null;
  try { saved = localStorage.getItem("${THEME_KEY}"); } catch {}
  document.documentElement.dataset.theme = saved === "light" ? "light" : "dark";
})()`;

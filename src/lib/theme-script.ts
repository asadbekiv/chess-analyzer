// Apart from theme.ts because the layout, which uses this, renders without React hooks.

export const THEME_KEY = "chess-analyzer:v1:theme";

/**
 * Runs in <head> before anything is drawn, so the page never flashes the wrong
 * colors. Follows the device until the visitor picks a theme themselves.
 */
export const THEME_SCRIPT = `(() => {
  const device = matchMedia("(prefers-color-scheme: dark)");
  const apply = () => {
    let saved = null;
    try { saved = localStorage.getItem("${THEME_KEY}"); } catch {}
    document.documentElement.dataset.theme = saved || (device.matches ? "dark" : "light");
  };
  apply();
  device.addEventListener("change", apply);
})()`;

import { DEFAULT_THEME, THEME_STORAGE_KEY } from "./theme";

/**
 * Runs synchronously in <head> before first paint, so the stored theme is
 * applied without a flash. Mirrors `resolveTheme` in plain ES5.
 */
export const themeScript = `(function(){try{
var p=localStorage.getItem("${THEME_STORAGE_KEY}")||"${DEFAULT_THEME}";
if(p==="system")p=matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";
if(p==="light"||p==="dark")document.documentElement.dataset.theme=p;
}catch(e){}})()`;

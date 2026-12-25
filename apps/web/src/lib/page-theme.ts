/**
 * The light or dark theme on <html>: a class and `color-scheme`. next-themes
 * keeps the choice (`localStorage.theme`: light, dark or system; the site's
 * default is dark), and this puts it on the page. next-themes would do that
 * once more as the page starts, though the class is already right: it takes
 * the class off and on again and adds a style for every element for a moment,
 * so the browser worked out the styles of the whole page three times (#1459).
 */
export type PageTheme = "dark" | "light";

const THEMES: PageTheme[] = ["light", "dark"];
const STILL =
	"*,*::before,*::after{-webkit-transition:none!important;transition:none!important}";

/** In <head>: the theme before the first paint, as plain ES5. */
export const PAGE_THEME_SCRIPT = `(function(){var t=null;try{t=localStorage.getItem("theme")}catch(e){}var light=t==="light"||(t==="system"&&!matchMedia("(prefers-color-scheme: dark)").matches);var d=document.documentElement;d.classList.add(light?"light":"dark");d.style.colorScheme=light?"light":"dark"})();`;

/** Whether <html> already shows `theme`, so there is nothing to change. */
export const showsTheme = (root: HTMLElement, theme: PageTheme): boolean =>
	root.style.colorScheme === theme &&
	THEMES.every((one) => root.classList.contains(one) === (one === theme));

/** Shows `theme` at once: nothing fades from the old colours to the new. */
export function showTheme(theme: PageTheme, nonce?: string): void {
	const root = document.documentElement;
	if (showsTheme(root, theme)) {
		return;
	}
	const still = document.createElement("style");
	if (nonce) {
		still.setAttribute("nonce", nonce);
	}
	still.append(STILL);
	document.head.append(still);
	root.classList.remove(...THEMES);
	root.classList.add(theme);
	root.style.colorScheme = theme;
	// The new colours count before the style goes again.
	window.getComputedStyle(document.body).getPropertyValue("color");
	setTimeout(() => still.remove(), 1);
}

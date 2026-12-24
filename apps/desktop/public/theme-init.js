// Applies the saved theme, site theme and low performance mode before the first paint (no flash). A
// file rather than an inline script: the CSP allows only 'self' scripts.
// Keep in sync with src/lib/theme.ts, src/lib/site-theme.ts and src/lib/lite.ts.
(() => {
	let theme = "dark";
	let lite = null;
	let siteTheme = null;
	try {
		theme = localStorage.getItem("theme") || "dark";
		lite = localStorage.getItem("low-performance");
		siteTheme = localStorage.getItem("site-theme");
	} catch {
		// Storage unavailable: default theme.
	}
	const dark =
		theme === "system"
			? window.matchMedia("(prefers-color-scheme: dark)").matches
			: theme === "dark";
	const root = document.documentElement;
	if (siteTheme) {
		root.setAttribute("data-site-theme", siteTheme);
	}
	root.toggleAttribute("data-lite", lite === "on" || lite === "auto-on");
	root.classList.toggle("dark", dark);
	root.classList.toggle("light", !dark);
	root.style.colorScheme = dark ? "dark" : "light";
})();

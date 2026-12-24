// Applies the saved theme, site theme and low performance mode before the first paint (no flash). A
// file rather than an inline script: the CSP allows only 'self' scripts.
// Keep in sync with src/lib/theme.ts, src/lib/site-theme.ts and src/lib/lite.ts.
(() => {
	let theme = "dark";
	let lite = null;
	let siteTheme = null;
	let own = [];
	try {
		theme = localStorage.getItem("theme") || "dark";
		lite = localStorage.getItem("low-performance");
		siteTheme = localStorage.getItem("site-theme");
		// The colours of a member's own design (#1947).
		own = Object.entries(
			JSON.parse(localStorage.getItem("site-theme-own")) ?? {}
		).filter(([name]) => name.startsWith("--mine-"));
	} catch {
		// Storage unavailable or unreadable: what was read so far.
	}
	const dark =
		theme === "system"
			? window.matchMedia("(prefers-color-scheme: dark)").matches
			: theme === "dark";
	const root = document.documentElement;
	if (siteTheme === "own") {
		for (const [name, value] of own) {
			root.style.setProperty(name, value);
		}
	}
	if (siteTheme && (siteTheme !== "own" || own.length > 0)) {
		root.setAttribute("data-site-theme", siteTheme);
	}
	root.toggleAttribute("data-lite", lite === "on" || lite === "auto-on");
	root.classList.toggle("dark", dark);
	root.classList.toggle("light", !dark);
	root.style.colorScheme = dark ? "dark" : "light";
})();

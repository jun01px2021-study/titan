// Applies the saved theme and low performance mode before the first paint (no flash). A file rather
// than an inline script: the CSP allows only 'self' scripts.
// Keep in sync with src/lib/theme.ts and src/lib/lite.ts.
(() => {
	let theme = "dark";
	let lite = null;
	try {
		theme = localStorage.getItem("theme") || "dark";
		lite = localStorage.getItem("low-performance");
	} catch {
		// Storage unavailable: default theme.
	}
	const dark =
		theme === "system"
			? window.matchMedia("(prefers-color-scheme: dark)").matches
			: theme === "dark";
	const root = document.documentElement;
	root.toggleAttribute("data-lite", lite === "on" || lite === "auto-on");
	root.classList.toggle("dark", dark);
	root.classList.toggle("light", !dark);
	root.style.colorScheme = dark ? "dark" : "light";
})();

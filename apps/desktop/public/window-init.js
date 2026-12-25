// Shows the window with the splash in it before the launcher's own code is
// read (#1459): the first `set_window_chrome` call reveals it
// (src-tauri/src/window_chrome.rs). Deferred, so it runs after the stylesheet
// and before main.tsx, which keeps the frame in step from then on.
// Keep in sync with useWindowChromeSync (src/lib/window-chrome.ts).
(() => {
	const tauri = window.__TAURI_INTERNALS__;
	const root = document.documentElement;
	// The page's own colour, also of a site theme. Without a stylesheet there
	// is none, and main.tsx shows the window.
	if (!(tauri && getComputedStyle(root).getPropertyValue("--background"))) {
		return;
	}
	const probe = document.createElement("div");
	probe.style.cssText =
		"position:absolute;visibility:hidden;background:var(--background)";
	document.body.append(probe);
	const colour = getComputedStyle(probe).backgroundColor;
	probe.remove();
	const canvas = document
		.createElement("canvas")
		.getContext("2d", { willReadFrequently: true });
	if (!canvas) {
		return;
	}
	canvas.fillStyle = "#000";
	canvas.fillStyle = colour;
	canvas.fillRect(0, 0, 1, 1);
	const rgb = [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3);
	const hex = rgb.map((part) => part.toString(16).padStart(2, "0")).join("");
	let theme = null;
	try {
		theme = localStorage.getItem("theme");
	} catch {
		// Storage unavailable: the default theme.
	}
	tauri
		.invoke("set_window_chrome", {
			caption: `#${hex}`,
			dark: root.classList.contains("dark"),
			system: theme === "system",
		})
		.catch(() => {
			// main.tsx asks again.
		});
})();

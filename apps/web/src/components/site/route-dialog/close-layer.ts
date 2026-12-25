/** How long a window gets to take its own step out of the history. */
const STEP_BACK_MS = 150;

/**
 * Closes the window a pressed link is in (an item's, a menu's, the side
 * panel), then goes on; at once when it is in none. Such a window can have a
 * step of its own in the history: closing it goes Back, and that Back comes
 * later. It has to land first, or it would undo the page that opens next.
 */
export function closeLayerThen(pressed: EventTarget | null, next: () => void) {
	const layer =
		pressed instanceof Element ? pressed.closest("[role=dialog]") : null;
	if (!layer) {
		next();
		return;
	}
	let timer = 0;
	const goOn = () => {
		window.clearTimeout(timer);
		window.removeEventListener("popstate", goOn);
		// After the router has read that step.
		window.setTimeout(next, 0);
	};
	window.addEventListener("popstate", goOn);
	timer = window.setTimeout(goOn, STEP_BACK_MS);
	layer.dispatchEvent(
		new KeyboardEvent("keydown", {
			bubbles: true,
			cancelable: true,
			key: "Escape",
		})
	);
}

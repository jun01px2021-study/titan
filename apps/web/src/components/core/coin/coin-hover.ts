// When a coin in an item tile turns: while the mouse is on the thing it sits
// in, not only on the small picture itself.

/**
 * The link, button or tile a coin sits in: pointing anywhere at it turns the
 * coin. `[data-quality]` is on every item tile (`itemFrame`).
 */
export const hoverHost = (coin: Element): Element =>
	coin.closest("a[href], button") ??
	coin.closest("[data-quality]") ??
	coin.parentElement ??
	coin;

/**
 * Calls `start` when a mouse or a pen comes onto `host`, and what `start`
 * returned when it leaves. A finger has no hover: a tap opens the item, and
 * the coin turns there. Returns the clean-up, which stops it as well.
 */
export function whileHovered(
	host: EventTarget,
	start: () => () => void
): () => void {
	let stop: (() => void) | null = null;
	const enter = (event: Event) => {
		if ((event as PointerEvent).pointerType !== "touch") {
			stop ??= start();
		}
	};
	const leave = () => {
		stop?.();
		stop = null;
	};
	host.addEventListener("pointerenter", enter);
	host.addEventListener("pointerleave", leave);
	return () => {
		host.removeEventListener("pointerenter", enter);
		host.removeEventListener("pointerleave", leave);
		leave();
	};
}

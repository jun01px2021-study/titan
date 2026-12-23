/*
 * The moving shine of Titanium tiles (item-frame.css) runs only while a tile
 * is on screen, so a full inventory stays smooth. One observer for them all;
 * it marks the tile itself, without a render.
 */
let observer: IntersectionObserver | null = null;

function shared(): IntersectionObserver {
	observer ??= new IntersectionObserver((entries) => {
		for (const { isIntersecting, target } of entries) {
			target.toggleAttribute("data-shine", isIntersecting);
		}
	});
	return observer;
}

/** The `ref` of a Titanium tile. A browser that cannot tell shows no shine. */
export function watchShine(tile: Element | null) {
	if (!tile || typeof IntersectionObserver === "undefined") {
		return;
	}
	shared().observe(tile);
	return () => shared().unobserve(tile);
}

/** `watchShine` for a quality that shines, no ref for any other. */
export const shineRef = (quality: string) =>
	quality.toLowerCase() === "titanium" ? watchShine : undefined;

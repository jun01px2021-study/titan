/*
 * The light on Titanium tiles (item-frame.css). It moves only while a tile is
 * on screen, so a full inventory stays smooth: one observer for them all, which
 * marks the tile itself, without a render. Every tile has its own pace, so a
 * page of them never lights up at once, and under a mouse the light at rest
 * follows the pointer.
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

const percent = (at: number, size: number) =>
	`${Math.round((at / Math.max(size, 1)) * 100)}%`;

function follow({
	clientX,
	clientY,
	currentTarget,
	pointerType,
}: PointerEvent) {
	if (pointerType !== "mouse") {
		return;
	}
	const tile = currentTarget as HTMLElement;
	const box = tile.getBoundingClientRect();
	tile.style.setProperty("--shine-x", percent(clientX - box.left, box.width));
	tile.style.setProperty("--shine-y", percent(clientY - box.top, box.height));
}

function rest({ currentTarget }: PointerEvent) {
	const { style } = currentTarget as HTMLElement;
	style.removeProperty("--shine-x");
	style.removeProperty("--shine-y");
}

/** The `ref` of a Titanium tile. A browser that cannot tell shows it still. */
export function watchShine(tile: HTMLElement | null) {
	if (!tile || typeof IntersectionObserver === "undefined") {
		return;
	}
	tile.style.setProperty("--shine-wait", `${(Math.random() * 7).toFixed(1)}s`);
	tile.style.setProperty(
		"--shine-every",
		`${(11 + Math.random() * 5).toFixed(1)}s`
	);
	tile.addEventListener("pointermove", follow, { passive: true });
	tile.addEventListener("pointerleave", rest);
	shared().observe(tile);
	return () => {
		tile.removeEventListener("pointermove", follow);
		tile.removeEventListener("pointerleave", rest);
		shared().unobserve(tile);
	};
}

/** `watchShine` for a quality that shines, no ref for any other. */
export const shineRef = (quality: string) =>
	quality.toLowerCase() === "titanium" ? watchShine : undefined;

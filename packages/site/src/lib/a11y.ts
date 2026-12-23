// Small accessibility helpers shared by client components (no React here, so
// server code and tests can import them).

/** Id of the shell's single <main> (also the skip link's target). */
export const MAIN_CONTENT_ID = "main-content";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

/** The attribute on <html> while low performance mode is on (lib/accent.ts). */
export const LITE_ATTRIBUTE = "data-lite";

/** True while low performance mode is on (React: hooks/use-lite.ts). */
export function isLite(): boolean {
	return (
		typeof document !== "undefined" &&
		(document.documentElement?.hasAttribute?.(LITE_ATTRIBUTE) ?? false)
	);
}

/**
 * True when the viewer asked the OS for reduced motion. Only for a one-off
 * opening that low performance mode still plays, marked `data-lite-plays`
 * (lite.css in packages/ui); everything else asks `prefersReducedMotion`.
 */
export function asksForReducedMotion(): boolean {
	return (
		typeof window !== "undefined" &&
		typeof window.matchMedia === "function" &&
		window.matchMedia(REDUCED_MOTION).matches
	);
}

/**
 * True when nothing may move: the viewer asked the OS for reduced motion, or
 * low performance mode is on. Every effect asks this, never the media query
 * itself (lib/lite-guard.test.ts in apps/web).
 */
export function prefersReducedMotion(): boolean {
	return isLite() || asksForReducedMotion();
}

/** Calls `listener` when low performance mode goes on or off. */
export function subscribeLite(listener: () => void): () => void {
	const observer = new MutationObserver(listener);
	observer.observe(document.documentElement, {
		attributeFilter: [LITE_ATTRIBUTE],
		attributes: true,
	});
	return () => observer.disconnect();
}

/** Calls `listener` when the answer of `prefersReducedMotion` may change. */
export function subscribeReducedMotion(listener: () => void): () => void {
	const query = window.matchMedia(REDUCED_MOTION);
	query.addEventListener("change", listener);
	const stop = subscribeLite(listener);
	return () => {
		query.removeEventListener("change", listener);
		stop();
	};
}

/** `behavior` for scrollIntoView / scrollTo: smooth unless reduced motion. */
export function scrollBehavior(): ScrollBehavior {
	return prefersReducedMotion() ? "auto" : "smooth";
}

/**
 * Move keyboard focus on purpose after the focused control was removed (a
 * dismissed banner, a bought listing): the next frame, so React has
 * committed the new tree. `target` is an element, a selector or a getter;
 * falls back to the page's <main>. Never steals focus from a field the user
 * already moved to.
 */
export function moveFocus(
	target?: HTMLElement | string | (() => HTMLElement | null | undefined) | null
): void {
	if (typeof window === "undefined") {
		return;
	}
	const before = document.activeElement;
	window.requestAnimationFrame(() => {
		const active = document.activeElement;
		const movedOn =
			active !== null &&
			active !== document.body &&
			active !== before &&
			active.isConnected;
		if (movedOn) {
			return;
		}
		let el: HTMLElement | null | undefined = null;
		if (typeof target === "string") {
			el = document.querySelector<HTMLElement>(target);
		} else if (typeof target === "function") {
			el = target();
		} else if (target) {
			el = target;
		}
		if (!el?.isConnected) {
			el = document.getElementById(MAIN_CONTENT_ID);
		}
		el?.focus({ preventScroll: false });
	});
}

/** Focus the page's <main> (after the focused control unmounted). */
export function focusMainContent(): void {
	moveFocus(null);
}

const ANNOUNCER_ID = "hype-announcer";

/**
 * Polite screen-reader announcement for results that arrive by polling (a
 * coinflip settling, a new trade offer, a posted reply): one shared, visually
 * hidden `role="status"` region, created on first use. Repeating the same
 * text re-announces it.
 */
export function announce(message: string): void {
	if (typeof document === "undefined" || !message) {
		return;
	}
	let region = document.getElementById(ANNOUNCER_ID);
	if (!region) {
		region = document.createElement("div");
		region.id = ANNOUNCER_ID;
		region.setAttribute("role", "status");
		region.setAttribute("aria-live", "polite");
		region.setAttribute("aria-atomic", "true");
		region.className = "sr-only";
		document.body.append(region);
	}
	const target = region;
	target.textContent = "";
	// A fresh text node after a tick, so identical messages are read again.
	window.setTimeout(() => {
		target.textContent = message;
	}, 50);
}

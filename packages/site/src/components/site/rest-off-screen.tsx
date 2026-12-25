"use client";

import { useEffect } from "react";

import { pacedEasing } from "./paint-pace";

/** Set on an element whose endless animation is out of sight (rest-off-screen.css). */
const MARK = "data-off-screen";
/** They start again a little before they scroll into view. */
const MARGIN = "200px";

/** What moves for ever on the element, its ::before and its ::after. */
function endlessOf(el: Element): KeyframeEffect[] {
	const endless: KeyframeEffect[] = [];
	for (const { effect, timeline } of el.getAnimations({ subtree: true })) {
		// The page's own clock only: a scroll-driven one stands still by itself.
		if (
			timeline === document.timeline &&
			effect instanceof KeyframeEffect &&
			effect.target === el &&
			effect.getComputedTiming().iterations === Number.POSITIVE_INFINITY
		) {
			endless.push(effect);
		}
	}
	return endless;
}

/** Fewer pictures a second for what the graphics card cannot move alone. */
function pace(effect: KeyframeEffect) {
	const { duration, easing } = effect.getTiming();
	if (easing !== "linear" || typeof duration !== "number") {
		return;
	}
	const paced = pacedEasing(
		duration,
		effect.getKeyframes().flatMap((frame) => Object.keys(frame))
	);
	if (paced) {
		effect.updateTiming({ easing: paced });
	}
}

/** An <svg> inside another has no box of its own on the page. */
function outerSvg(el: Element): Element {
	let outer = el;
	while (outer instanceof SVGElement && outer.ownerSVGElement) {
		outer = outer.ownerSVGElement;
	}
	return outer;
}

/**
 * The still box an element moves in. The element itself may start out of sight
 * and move in (a ticker, a raindrop), so its own place says nothing. Null: it
 * is not in a box that scrolls away, so it is left alone.
 */
function boxOf(el: Element): Element | null {
	if (getComputedStyle(el).position === "fixed") {
		return null;
	}
	const outer = outerSvg(el);
	let box = outer === el ? el.parentElement : outer;
	while (box && box !== document.body) {
		const { height, width } = box.getBoundingClientRect();
		if (width > 0 && height > 0 && box.getAnimations().length === 0) {
			return box;
		}
		box = box.parentElement;
	}
	return null;
}

/**
 * Holds every endless CSS animation still while its box is off screen, on all
 * pages at once: a long page ran a hundred of them that nobody saw. The ones
 * on screen that the page must paint itself are paced (paint-pace.ts). Holds no
 * element of a page that is gone (weak lists only).
 */
function restOffScreen(): () => void {
	const boxes = new WeakMap<Element, Element>();
	const away = new WeakSet<Element>();

	// All boxes that left at once: asking for the animations makes the browser
	// work out the styles again after every mark, so it is asked one time.
	const rest = (left: Set<Element>) => {
		for (const { effect } of left.size > 0 ? document.getAnimations() : []) {
			const el = effect instanceof KeyframeEffect ? effect.target : null;
			const box = el && boxes.get(el);
			if (box && left.has(box)) {
				el.setAttribute(MARK, "");
			}
		}
	};
	const wake = (box: Element) => {
		away.delete(box);
		for (const el of box.querySelectorAll(`[${MARK}]`)) {
			if (boxes.get(el) === box) {
				el.removeAttribute(MARK);
			}
		}
	};
	const observer = new IntersectionObserver(
		(entries) => {
			const left = new Set<Element>();
			for (const { isIntersecting, target } of entries) {
				if (isIntersecting) {
					left.delete(target);
					wake(target);
				} else {
					left.add(target);
					away.add(target);
				}
			}
			rest(left);
		},
		{ rootMargin: MARGIN }
	);
	const watch = (el: Element) => {
		const endless = endlessOf(el);
		for (const effect of endless) {
			pace(effect);
		}
		if (boxes.has(el) || endless.length === 0) {
			return;
		}
		const box = boxOf(el);
		if (!box) {
			return;
		}
		boxes.set(el, box);
		if (away.has(box)) {
			el.setAttribute(MARK, "");
		}
		observer.observe(box);
	};

	const onStart = ({ target }: Event) => {
		if (target instanceof Element) {
			watch(target);
		}
	};
	document.addEventListener("animationstart", onStart);
	for (const { effect } of document.getAnimations()) {
		if (effect instanceof KeyframeEffect && effect.target) {
			watch(effect.target);
		}
	}
	return () => {
		document.removeEventListener("animationstart", onStart);
		observer.disconnect();
		for (const el of document.querySelectorAll(`[${MARK}]`)) {
			el.removeAttribute(MARK);
		}
	};
}

/** Mounted once, in components/providers.tsx. Draws nothing. */
export function RestOffScreen() {
	useEffect(() => {
		if (typeof IntersectionObserver === "undefined") {
			return;
		}
		return restOffScreen();
	}, []);
	return null;
}

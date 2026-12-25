"use client";

import { cn } from "@hype/ui/lib/utils";
import { type ReactNode, useLayoutEffect, useRef } from "react";

/** Rows on the page whose tags may wrap out of sight, refitted together. */
const rows = new Set<HTMLElement>();
/** Rows drawn in this commit, fitted together before the browser paints. */
const fresh = new Set<HTMLElement>();
/** The width each row has as far as we know, px. */
const known = new WeakMap<Element, number>();
/** Rows to fit again in the next frame. */
const due = new Set<HTMLElement>();
let frame = 0;

/**
 * The width of what shows on the name's line, or null when that is the whole
 * box. A tag that wrapped out of sight sits on another line, so it is left
 * out; a tag hidden on phones has no size.
 */
export function shownWidth(box: HTMLElement): number | null {
	const name = box.querySelector<HTMLElement>("[data-name-text]");
	const whole = box.getBoundingClientRect();
	if (!name || whole.width === 0) {
		return null;
	}
	const line = name.getBoundingClientRect();
	let { right } = line;
	for (const tag of box.querySelectorAll<HTMLElement>("[data-name-tag]")) {
		const r = tag.getBoundingClientRect();
		if (r.width > 0 && Math.abs(r.top - line.top) < 1) {
			right = Math.max(right, r.right);
		}
	}
	const shown = Math.ceil(right - whole.left);
	return shown < whole.width - 1 ? shown : null;
}

/**
 * Let every box take the room it can, then hold each to what it shows. All
 * writes, then all reads, then all writes: one layout for the whole list.
 * What each box ends up with is kept, so the observer can tell its own work
 * from a real change.
 */
function refit(boxes: Iterable<HTMLElement>) {
	const list = [...boxes].filter((box) => box.isConnected);
	for (const box of list) {
		box.style.maxWidth = "";
	}
	const widths = list.map((box) => {
		const width = shownWidth(box);
		known.set(box, width ?? box.getBoundingClientRect().width);
		return width;
	});
	for (const [i, box] of list.entries()) {
		const width = widths[i];
		if (typeof width === "number") {
			box.style.maxWidth = `${width}px`;
		}
	}
}

const refitDue = () => {
	frame = 0;
	const list = [...due];
	due.clear();
	refit(list);
};

const queue = (box: HTMLElement) => {
	due.add(box);
	if (!frame) {
		frame = requestAnimationFrame(refitDue);
	}
};

const queueAll = () => {
	for (const box of rows) {
		queue(box);
	}
};

const refitFresh = () => {
	const list = [...fresh];
	fresh.clear();
	refit(list);
};

/** A width the page did not know yet, by more than rounding. */
export const isNewWidth = (before: number | undefined, width: number) =>
	before === undefined || Math.abs(before - width) >= 1;

/**
 * A row that changes size (its time label, a drawer) is refitted too, and only
 * that row. A row that just got the width it was held to is left alone.
 */
let observer: ResizeObserver | null = null;

const resized = (changes: ResizeObserverEntry[]) => {
	for (const { borderBoxSize, target } of changes) {
		const width = borderBoxSize[0]?.inlineSize ?? 0;
		if (isNewWidth(known.get(target), width)) {
			queue(target as HTMLElement);
		}
		known.set(target, width);
	}
};

/**
 * The one-line box of a tagged name in a list row (`TaggedName`). A tag that
 * does not fit wraps out of sight, but a wrapped box keeps the full width of
 * the row, so a nameplate behind it ran on empty past the name (#698). After
 * layout, and before the page is painted, the box is held to the width of
 * what shows. It is measured again when the window or the box changes size,
 * or the fonts arrive.
 *
 * `transition-none`: reduced motion and the low performance mode give every
 * element a 0.01 ms transition, on all properties unless it names its own. The
 * width read right after the hold is let go was then still the old one, so the
 * box jumped between its two widths on every frame, for ever (#1822).
 */
export function ShownWidth({
	children,
	className,
}: {
	children: ReactNode;
	className?: string;
}) {
	const ref = useRef<HTMLSpanElement>(null);
	useLayoutEffect(() => {
		const box = ref.current;
		if (!box) {
			return;
		}
		if (fresh.size === 0) {
			queueMicrotask(refitFresh);
		}
		fresh.add(box);
		rows.add(box);
		if (rows.size === 1) {
			window.addEventListener("resize", queueAll);
			document.fonts?.addEventListener("loadingdone", queueAll);
		}
		if (!observer && typeof ResizeObserver !== "undefined") {
			observer = new ResizeObserver(resized);
		}
		observer?.observe(box);
		return () => {
			rows.delete(box);
			fresh.delete(box);
			due.delete(box);
			observer?.unobserve(box);
			if (rows.size === 0) {
				window.removeEventListener("resize", queueAll);
				document.fonts?.removeEventListener("loadingdone", queueAll);
			}
		};
	});
	return (
		<span className={cn("transition-none", className)} ref={ref}>
			{children}
		</span>
	);
}

"use client";

import {
	type PointerEvent as ReactPointerEvent,
	type RefObject,
	useEffect,
	useRef,
	useState,
} from "react";

import { dropIndex } from "@/lib/drop-index";

/** This close to the strip's edge (px), holding a card scrolls it. */
const EDGE = 48;
/** Fastest edge scroll, px per frame. */
const EDGE_SPEED = 10;

interface StripDrag {
	/** How far the card has moved, in px. */
	dx: number;
	id: string;
	/** The landing line's place in the strip; null where the card already is. */
	line: number | null;
}

/**
 * hooks/use-row-drag for a strip that runs sideways: drag to reorder the
 * `[data-card]` elements of `list` by a grip, with the `scroller` around it
 * moving by itself near its ends.
 */
export function useStripDrag(
	list: RefObject<HTMLElement | null>,
	scroller: RefObject<HTMLElement | null>,
	ids: readonly string[],
	onDrop: (id: string, to: number) => void
) {
	const [drag, setDrag] = useState<StripDrag | null>(null);
	const abort = useRef<(() => void) | null>(null);
	useEffect(() => () => abort.current?.(), []);

	const start = (id: string) => (event: ReactPointerEvent<HTMLElement>) => {
		const box = list.current;
		const from = ids.indexOf(id);
		if (event.button !== 0 || !box || from < 0) {
			return;
		}
		event.preventDefault();
		abort.current?.();
		const grip: HTMLElement = event.currentTarget;
		grip.setPointerCapture(event.pointerId);
		grip.focus({ preventScroll: true });

		const origin = box.getBoundingClientRect().left;
		const cards = [...box.querySelectorAll<HTMLElement>("[data-card]")].map(
			(card) => {
				const rect = card.getBoundingClientRect();
				return { end: rect.right - origin, start: rect.left - origin };
			}
		);
		const own = cards[from];
		const [first] = cards;
		const last = cards.at(-1);
		if (!(own && first && last)) {
			return;
		}
		const middle = (own.start + own.end) / 2;
		const others = cards
			.filter((_, i) => i !== from)
			.map((card) => (card.start + card.end) / 2);
		// Measured from the strip, not the window, so scrolling it counts too.
		const grabbed = event.clientX - origin;
		let pointerX = event.clientX;
		let to = from;

		const update = () => {
			const at = pointerX - box.getBoundingClientRect().left;
			const dx = Math.min(
				last.end - own.end,
				Math.max(first.start - own.start, at - grabbed)
			);
			to = dropIndex(others, middle + dx);
			const landing = cards[to];
			let line: number | null = null;
			if (landing && to !== from) {
				line = to < from ? landing.start : landing.end;
			}
			setDrag({ dx, id, line });
		};

		let frame = 0;
		const edgeScroll = () => {
			frame = requestAnimationFrame(edgeScroll);
			const view = scroller.current;
			if (!view) {
				return;
			}
			const rect = view.getBoundingClientRect();
			const over =
				Math.max(0, pointerX - (rect.right - EDGE)) -
				Math.max(0, rect.left + EDGE - pointerX);
			const before = view.scrollLeft;
			view.scrollLeft +=
				(Math.max(-EDGE, Math.min(EDGE, over)) / EDGE) * EDGE_SPEED;
			if (view.scrollLeft !== before) {
				update();
			}
		};
		frame = requestAnimationFrame(edgeScroll);

		const listening = new AbortController();
		const { signal } = listening;
		const stop = () => {
			listening.abort();
			cancelAnimationFrame(frame);
			abort.current = null;
			setDrag(null);
		};
		abort.current = stop;
		grip.addEventListener(
			"pointermove",
			(e) => {
				pointerX = e.clientX;
				update();
			},
			{ signal }
		);
		grip.addEventListener("pointercancel", stop, { signal });
		grip.addEventListener(
			"pointerup",
			() => {
				stop();
				if (to !== from) {
					onDrop(id, to);
				}
			},
			{ signal }
		);
	};

	return { drag, start };
}

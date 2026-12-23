"use client";

import {
	type PointerEvent as ReactPointerEvent,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";
import { flushSync } from "react-dom";

import type { Attachments } from "@/lib/picture-attachments";

/** A finger rests this long (ms) on a card to pick it up; a swipe scrolls. */
const HOLD = 220;
/** A finger that moves further (px) before that is scrolling the row. */
const SLOP = 8;
/** A mouse press that moves less than this (px) is a click, not a drag. */
const START = 4;
/** This close to the row's end (px), holding a card scrolls it. */
const EDGE = 40;
/** Fastest edge scroll, px per frame. */
const EDGE_SPEED = 9;

const clamp = (value: number, low: number, high: number) =>
	Math.min(Math.max(value, low), Math.max(low, high));

/**
 * The place a held card takes with the pointer at `x`: past the middle of
 * another card it takes that card's place. `boxes` are the cards in their
 * order, `at` is the place of the held one, whose own box does not count.
 */
export function placeUnder(
	x: number,
	at: number,
	boxes: readonly { left: number; width: number }[]
): number {
	const middle = ({ left, width }: { left: number; width: number }) =>
		left + width / 2;
	const before = boxes.findIndex((box, i) => i < at && x < middle(box));
	if (before >= 0) {
		return before;
	}
	const after = boxes.findLastIndex((box, i) => i > at && x > middle(box));
	return after >= 0 ? after : at;
}

/**
 * Drags the cards of a draft's pictures along their row: with a mouse at
 * once, with a finger or a pen after a short hold, so the row still scrolls
 * under a swipe. The card stays under the pointer while the others make room.
 * Escape, or a call that takes the screen, puts it back.
 */
export function usePictureDrag(
	store: Attachments,
	/** After a drop at another place. */
	onMoved: (place: number) => void
) {
	const [dragging, setDragging] = useState<string | null>(null);
	const lifted = useRef<boolean>(false);
	const abort = useRef<(() => void) | null>(null);
	useEffect(() => () => abort.current?.(), []);

	/**
	 * Keeps the page still under a finger that holds a card. Safari only
	 * listens to this when it was there before the touch began.
	 */
	const row = useCallback((element: HTMLUListElement | null) => {
		if (!element) {
			return;
		}
		const still = (event: TouchEvent) => {
			if (lifted.current) {
				event.preventDefault();
				event.stopPropagation();
			}
		};
		element.addEventListener("touchmove", still, { passive: false });
		return () => element.removeEventListener("touchmove", still);
	}, []);

	const placeOf = (id: string) =>
		store.get().findIndex((picture) => picture.id === id);

	const start = (id: string) => (event: ReactPointerEvent<HTMLLIElement>) => {
		const card = event.currentTarget;
		const line = card.parentElement;
		if (
			!line ||
			event.button !== 0 ||
			!event.isPrimary ||
			(event.target as Element).closest("button")
		) {
			return;
		}
		abort.current?.();
		const { pointerId } = event;
		const byMouse = event.pointerType === "mouse";
		const from = placeOf(id);
		const pressed = { x: event.clientX, y: event.clientY };
		const grip = event.clientX - card.getBoundingClientRect().left;
		let { x } = pressed;
		/** How far the card is drawn from its place in the row. */
		let shift = 0;
		let frame = 0;
		let hold: ReturnType<typeof setTimeout> | undefined;

		const follow = () => {
			frame = requestAnimationFrame(follow);
			const area = line.getBoundingClientRect();
			const over =
				Math.max(0, x - (area.right - EDGE)) -
				Math.max(0, area.left + EDGE - x);
			line.scrollLeft += (clamp(over, -EDGE, EDGE) / EDGE) * EDGE_SPEED;
			const at = placeOf(id);
			const to = placeUnder(
				x,
				at,
				Array.from(line.children, (other) => other.getBoundingClientRect())
			);
			if (to !== at) {
				// In this frame, so the card is measured where it now belongs.
				flushSync(() => store.move(id, to));
			}
			const own = card.getBoundingClientRect();
			const rest = own.left - shift;
			shift = clamp(x - grip, area.left, area.right - own.width) - rest;
			card.style.translate = `${shift}px`;
		};
		const lift = () => {
			lifted.current = true;
			setDragging(id);
			frame = requestAnimationFrame(follow);
		};

		const listening = new AbortController();
		const stop = (keep: boolean) => {
			listening.abort();
			clearTimeout(hold);
			cancelAnimationFrame(frame);
			abort.current = null;
			if (!lifted.current) {
				return;
			}
			lifted.current = false;
			card.style.translate = "";
			setDragging(null);
			const at = placeOf(id);
			if (!keep) {
				store.move(id, from);
			} else if (at !== from) {
				onMoved(at);
			}
		};
		abort.current = () => stop(false);
		if (!byMouse) {
			hold = setTimeout(lift, HOLD);
		}

		// On the window and first: a card that changes place loses its pointer,
		// and the sheet around the row must not move along.
		const options = { capture: true, signal: listening.signal };
		window.addEventListener(
			"pointermove",
			(move) => {
				if (move.pointerId !== pointerId) {
					return;
				}
				({ clientX: x } = move);
				if (lifted.current) {
					move.stopPropagation();
					return;
				}
				const far = Math.hypot(x - pressed.x, move.clientY - pressed.y);
				if (byMouse && far >= START) {
					lift();
				} else if (!byMouse && far > SLOP) {
					stop(false);
				}
			},
			options
		);
		window.addEventListener(
			"pointerup",
			(up) => {
				if (up.pointerId === pointerId) {
					stop(true);
				}
			},
			options
		);
		window.addEventListener(
			"pointercancel",
			(gone) => {
				if (gone.pointerId === pointerId) {
					stop(false);
				}
			},
			options
		);
		window.addEventListener(
			"keydown",
			(key) => {
				if (key.key === "Escape" && lifted.current) {
					// Only the drag ends, not the window it is in.
					key.preventDefault();
					key.stopPropagation();
					stop(false);
				}
			},
			options
		);
		window.addEventListener(
			"contextmenu",
			(menu) => {
				// A long press asks for the browser's menu of the picture.
				if (!byMouse) {
					menu.preventDefault();
				}
			},
			options
		);
	};

	return { dragging, row, start };
}

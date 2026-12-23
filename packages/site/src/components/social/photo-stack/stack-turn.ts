"use client";

/*
 * Turning a card stack: the drag, the flick, the settle and the arrow keys.
 * Shared by the pictures of a post (stack-ring.tsx) and the contracts stack
 * on /contracts. Ported from Update Night's attachment carousel (Bencho's
 * Carousel block, MIT, Lorenzo Cabra, see LICENSE in this folder).
 *
 * A slot's place is written straight to its node on every frame, so it never
 * trails the finger. `place` does the writing; keep it outside the component.
 */

import type { KeyboardEvent, PointerEvent } from "react";
import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";

import {
	frontIndex,
	keyStep,
	mix,
	PULL_PER_FRAME,
	stepsToFront,
	throwTarget,
} from "./stack-geometry";
import { useInView, useReducedMotion } from "./stack-motion";

/** How long a turn takes to settle, in milliseconds. */
const SETTLE_MS = 620;
/** With less motion asked for, a short plain slide. */
const SLIDE_MS = 240;
/** A pointer that moves less than this, in pixels, is a tap, not a drag. */
const TAP_SLOP = 3;
/** The longest drag that turns one step, in pixels, however wide the card. */
const MOST_PULL = 240;
/** Width of a card when nothing has been measured yet, in pixels. */
const FALLBACK_CARD_WIDTH = 320;

const easeOut = (t: number) => 1 - (1 - t) ** 4;

interface Drag {
	/** The card the pointer went down on, if any. */
	hit: number | null;
	last: number;
	moved: boolean;
	pull: number;
	time: number;
	turn0: number;
	velocity: number;
	x0: number;
}

function cardUnder(target: EventTarget): number | null {
	if (!(target instanceof Element)) {
		return null;
	}
	const slot = target.closest<HTMLElement>("[data-photo-index]");
	return slot ? Number(slot.dataset.photoIndex) : null;
}

/** Writes the place of slot `index` for a stack of `count` at `turn`. */
export type PlaceSlot = (
	el: HTMLElement,
	index: number,
	turn: number,
	count: number
) => void;

export function useStackTurn({
	count,
	ignore,
	onFront,
	place,
	start = 0,
}: {
	count: number;
	/** A pointer that goes down on one of these (a selector) turns nothing. */
	ignore?: string;
	/** The front card was tapped. */
	onFront?: (index: number) => void;
	place: PlaceSlot;
	/** The card in front when it first draws. */
	start?: number;
}) {
	const still = useReducedMotion();
	const root = useRef<HTMLDivElement | null>(null);
	const inView = useInView(root);
	const slots = useRef<(HTMLElement | null)[]>([]);
	const turn = useRef(start);
	const aim = useRef(start);
	const settle = useRef(0);
	const drag = useRef<Drag | null>(null);
	const [held, setHeld] = useState(false);
	const [front, setFront] = useState(start);

	const paint = useCallback(() => {
		for (const [index, el] of slots.current.entries()) {
			if (el) {
				place(el, index, turn.current, count);
			}
		}
	}, [count, place]);

	// A slot that came, went or moved is put in its place before it is seen.
	useLayoutEffect(paint);

	// Off screen, a turn that was still settling lands at once.
	useEffect(() => {
		if (!inView) {
			cancelAnimationFrame(settle.current);
			turn.current = aim.current;
		}
		paint();
	}, [inView, paint]);

	useEffect(() => () => cancelAnimationFrame(settle.current), []);

	/*
	 * Quart-out from wherever it is to a whole position. It starts from the
	 * live value, so a second swipe during a turn carries on.
	 */
	function glide(to: number) {
		cancelAnimationFrame(settle.current);
		aim.current = to;
		setFront(frontIndex(to, count));
		const from = turn.current;
		if (!inView || from === to) {
			turn.current = to;
			paint();
			return;
		}
		const duration = still ? SLIDE_MS : SETTLE_MS;
		const begun = performance.now();
		const tick = (now: number) => {
			const progress = Math.min(1, (now - begun) / duration);
			turn.current = mix(from, to, easeOut(progress));
			paint();
			if (progress < 1) {
				settle.current = requestAnimationFrame(tick);
			}
		};
		settle.current = requestAnimationFrame(tick);
	}

	const step = (by: number) => glide(Math.round(aim.current) + by);

	/** Put card `index` in front at once, with no turn to watch. */
	const jump = useCallback((index: number) => {
		cancelAnimationFrame(settle.current);
		drag.current = null;
		setHeld(false);
		turn.current = index;
		aim.current = index;
		setFront(index);
	}, []);

	function down(event: PointerEvent<HTMLDivElement>) {
		// A drawer or dialog opened from a card is not part of the stack.
		if (
			event.button !== 0 ||
			!(event.target instanceof Element) ||
			!event.currentTarget.contains(event.target) ||
			(ignore && event.target.closest(ignore))
		) {
			return;
		}
		cancelAnimationFrame(settle.current);
		const cardWidth = slots.current[0]?.offsetWidth || FALLBACK_CARD_WIDTH;
		drag.current = {
			hit: cardUnder(event.target),
			last: event.clientX,
			moved: false,
			pull: Math.min(cardWidth * PULL_PER_FRAME, MOST_PULL),
			time: event.timeStamp,
			turn0: turn.current,
			velocity: 0,
			x0: event.clientX,
		};
		setHeld(true);
		event.currentTarget.setPointerCapture(event.pointerId);
	}

	function move(event: PointerEvent<HTMLDivElement>) {
		const { current } = drag;
		if (!current) {
			return;
		}
		const dx = event.clientX - current.x0;
		if (!current.moved && Math.abs(dx) > TAP_SLOP) {
			current.moved = true;
		}
		// Pixels per millisecond, smoothed so one jittery frame cannot fake a flick.
		const elapsed = Math.max(1, event.timeStamp - current.time);
		current.velocity =
			(current.velocity + (event.clientX - current.last) / elapsed) / 2;
		current.last = event.clientX;
		current.time = event.timeStamp;
		turn.current = current.turn0 - dx / current.pull;
		paint();
	}

	function up() {
		const { current } = drag;
		if (!current) {
			return;
		}
		drag.current = null;
		setHeld(false);
		if (current.moved) {
			glide(throwTarget(turn.current, current.velocity, current.pull));
			return;
		}
		const rest = Math.round(turn.current);
		if (current.hit === null) {
			glide(rest);
		} else if (current.hit === frontIndex(rest, count)) {
			glide(rest);
			onFront?.(current.hit);
		} else {
			glide(rest + stepsToFront(current.hit, rest, count));
		}
	}

	function cancel() {
		if (!drag.current) {
			return;
		}
		drag.current = null;
		setHeld(false);
		glide(Math.round(turn.current));
	}

	/** Turn it for an arrow key; other keys are left alone. */
	function turnByKey(event: KeyboardEvent<HTMLDivElement>) {
		const by = keyStep(event.key);
		if (by !== 0) {
			event.preventDefault();
			step(by);
		}
	}

	return {
		front,
		held,
		jump,
		/** Put these on the element that is dragged. */
		pointer: {
			onPointerCancel: cancel,
			onPointerDown: down,
			onPointerMove: move,
			onPointerUp: up,
		},
		root,
		slotRef: (index: number) => (el: HTMLElement | null) => {
			slots.current[index] = el;
		},
		step,
		turnByKey,
	};
}

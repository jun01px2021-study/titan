"use client";

// Dragging squads onto another wave (#1618). The grip already drags a squad
// up and down its list (hooks/use-row-drag); this listens beside it for a
// `[data-wave-drop]` under the pointer: a card of the strip, or a wave in the
// bar at the top. Dropped there, the squads move and the list stays as it was.

import {
	type PointerEvent as ReactPointerEvent,
	useEffect,
	useRef,
	useState,
} from "react";

/** What a new wave is called as a place to drop on. */
export const NEW_WAVE = "new";

/** This far (px) from where it was grabbed, a squad is being carried. */
const FAR = 8;
/** Where the label sits from the pointer; above a finger. */
const BESIDE = 16;
const ABOVE = -56;
/** Room kept for the label at the right of the page. */
const LABEL = 150;

interface Carry {
	ids: readonly string[];
	/** The wave under the pointer. */
	over: string | null;
}

const waveUnder = (x: number, y: number): string | null =>
	document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-wave-drop]")
		?.dataset.waveDrop ?? null;

export function useSquadCarry(
	openWave: string | undefined,
	onDrop: (ids: readonly string[], waveId: string) => void
) {
	const [carry, setCarry] = useState<Carry | null>(null);
	/** The label that follows the pointer. */
	const label = useRef<HTMLDivElement>(null);
	const abort = useRef<(() => void) | null>(null);
	const drop = useRef(onDrop);
	useEffect(() => {
		drop.current = onDrop;
	});
	useEffect(() => () => abort.current?.(), []);

	/** Call it before the list's own drag starts, with the same press. */
	const grab = (
		ids: readonly string[],
		event: ReactPointerEvent<HTMLElement>
	) => {
		if (event.button !== 0) {
			return;
		}
		abort.current?.();
		const grip: HTMLElement = event.currentTarget;
		const { clientX, clientY, pointerId, pointerType } = event;
		const lift = pointerType === "touch" ? ABOVE : BESIDE;
		let over: string | null = null;
		let carried = false;

		const listening = new AbortController();
		const { signal } = listening;
		const stop = () => {
			listening.abort();
			abort.current = null;
			setCarry(null);
		};
		abort.current = stop;
		/** Puts the list's own drag back where it began. */
		const cancelList = () =>
			grip.dispatchEvent(new PointerEvent("pointercancel", { pointerId }));

		grip.addEventListener(
			"pointermove",
			({ clientX: x, clientY: y }) => {
				if (!carried && Math.hypot(x - clientX, y - clientY) < FAR) {
					return;
				}
				const place = waveUnder(x, y);
				const next = place === openWave ? null : place;
				if (!carried || next !== over) {
					carried = true;
					over = next;
					setCarry({ ids, over });
				}
				label.current?.style.setProperty(
					"translate",
					`${Math.min(x + BESIDE, window.innerWidth - LABEL)}px ${y + lift}px`
				);
			},
			{ signal }
		);
		grip.addEventListener("pointercancel", stop, { signal });
		grip.addEventListener(
			"pointerup",
			(up) => {
				stop();
				if (over) {
					up.stopImmediatePropagation();
					cancelList();
					drop.current(ids, over);
				}
			},
			{ signal }
		);
		window.addEventListener(
			"keydown",
			(key) => {
				if (key.key === "Escape") {
					key.preventDefault();
					stop();
					cancelList();
				}
			},
			{ capture: true, signal }
		);
	};

	return { carry, grab, label };
}

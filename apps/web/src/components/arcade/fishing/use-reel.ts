"use client";

/**
 * The fight on the page: the shared engine of the contracts, played in real
 * time. It keeps the ticks on which the player pressed and let go, and that is
 * all the server gets; the server plays the same fight again.
 */
import {
	mayToggle,
	REEL_TICK_MS,
	type ReelSetup,
	reelRuns,
	reelStart,
	reelStep,
} from "@hype/contracts/fishing-reel";
import {
	type RefObject,
	useCallback,
	useEffect,
	useRef,
	useState,
} from "react";

/** A moment to see that it is on the hook before it starts to pull. */
const READY_MS = 600;

export function useReel(
	setup: ReelSetup | null,
	onEnd: (toggles: number[]) => void,
	/** Whether the button is down; a strike held on goes over into reeling. */
	down: RefObject<boolean>
) {
	const [view, setView] = useState(reelStart);
	/** Whether the player wants the line to come in. */
	const wants = useRef(false);
	const ended = useRef(onEnd);
	useEffect(() => {
		ended.current = onEnd;
	});

	useEffect(() => {
		if (!setup) {
			return;
		}
		const runs = reelRuns(setup);
		const toggles: number[] = [];
		const began = performance.now() + READY_MS;
		let state = reelStart();
		let frame = 0;
		wants.current = !setup.calm && down.current;
		setView(state);
		const play = () => {
			const due = Math.floor((performance.now() - began) / REEL_TICK_MS);
			const seen = state.tick;
			while (state.tick < due && !state.end) {
				const tick = state.tick + 1;
				let { held } = state;
				if (wants.current !== held && mayToggle(toggles, tick)) {
					toggles.push(tick);
					held = !held;
				}
				state = reelStep(setup, runs, state, held);
			}
			if (state.tick !== seen) {
				setView(state);
			}
			if (state.end) {
				ended.current(toggles);
				return;
			}
			frame = requestAnimationFrame(play);
		};
		frame = requestAnimationFrame(play);
		return () => cancelAnimationFrame(frame);
	}, [down, setup]);

	/** Reel in or let go. */
	const hold = useCallback((on: boolean) => {
		wants.current = on;
	}, []);
	/** One tap for each: reel in, let go. */
	const flip = useCallback(() => {
		wants.current = !wants.current;
	}, []);

	return { flip, hold, view };
}

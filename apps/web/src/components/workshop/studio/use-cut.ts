"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { announce } from "@/lib/a11y";
import type { Selection } from "@/lib/audio/selection";
import { type ClipRules, clipLimits, firstCut } from "@/lib/studio/clip";
import { findBestCut } from "@/lib/studio/motion";
import type { StudioSource } from "@/lib/studio/source";

/** The cut of a video. The first one is made for the player: the part where
 * the most moves, at a length the kind likes. */
export function useCut(source: StudioSource, rules: ClipRules) {
	const [cut, setCut] = useState<Selection>(() =>
		firstCut(rules, source.durationMs)
	);
	const [finding, setFinding] = useState(false);
	const running = useRef<AbortController | null>(null);

	const find = useCallback(
		async (length: number) => {
			running.current?.abort();
			const control = new AbortController();
			running.current = control;
			setFinding(true);
			let best: Selection | null = null;
			try {
				best = await findBestCut(source, rules, length, control.signal);
			} catch {
				// A frame did not load: the cut stays where it was.
			}
			if (running.current !== control || control.signal.aborted) {
				return;
			}
			running.current = null;
			setFinding(false);
			if (best) {
				setCut(best);
				announce("The best part is selected.");
			}
		},
		[rules, source]
	);

	useEffect(() => {
		if (source.durationMs > rules.startMs) {
			find(rules.startMs);
		}
		return () => running.current?.abort();
	}, [find, rules, source]);

	return {
		/** Moving the cut by hand ends a search. */
		change: (next: Selection) => {
			running.current?.abort();
			running.current = null;
			setFinding(false);
			setCut(next);
		},
		cut,
		find: () => find(cut.length),
		finding,
		limits: clipLimits(rules, source.durationMs),
	};
}

export type StudioCut = ReturnType<typeof useCut>;

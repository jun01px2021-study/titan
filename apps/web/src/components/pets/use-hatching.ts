"use client";

import type { PetRarity } from "@hype/contracts/pets/genes";
import { useEffect, useRef, useState } from "react";

import { readSkipRollChoice } from "@/components/inventory/chest-reel/skip-roll";
import { wantsCalmMotion } from "@/components/unbox/item-reveal-card";
import { playSfx } from "@/lib/sfx";

import {
	HATCH_EGG_MS,
	HATCH_KNOCKS_MS,
	type HatchPhase,
	hatchMoment,
} from "./hatch-moment";

/** The pet's cry comes as it stands up, after the shell broke. */
const REVEAL_MS = 250;

/**
 * The egg, the pet, the result, on timers. A result that was looked at, the
 * remembered skip choice, reduced motion, low performance mode and the Quiet
 * look start at the result.
 */
export function useHatching({
	rarity,
	seen,
	unusual,
}: {
	/** Of the pet that comes out; undefined when there is none. */
	rarity: PetRarity | undefined;
	seen: boolean;
	unusual: boolean;
}) {
	const [phase, setPhase] = useState<HatchPhase>(() =>
		!rarity || seen || readSkipRollChoice() || wantsCalmMotion()
			? "done"
			: "egg"
	);
	const heard = useRef<boolean>(seen);
	useEffect(() => {
		if (!rarity) {
			return;
		}
		const { holdMs, sound } = hatchMoment(rarity, unusual);
		const timers: number[] = [];
		const at = (ms: number, run: () => void) => {
			timers.push(window.setTimeout(run, ms));
		};
		const reveal = () => {
			if (!heard.current) {
				heard.current = true;
				playSfx(sound);
			}
		};
		if (phase === "egg") {
			for (const [k, ms] of HATCH_KNOCKS_MS.entries()) {
				at(ms, () =>
					playSfx("crateRattle", {
						pitch: 1.2 + k * 0.08,
						volume: 0.4 + k * 0.2,
					})
				);
			}
			at(HATCH_EGG_MS, () => setPhase("pet"));
		} else if (phase === "pet") {
			playSfx("crateBurst", { pitch: 1.2, volume: 0.8 });
			at(REVEAL_MS, reveal);
			at(holdMs, () => setPhase("done"));
		} else {
			reveal();
		}
		return () => {
			for (const timer of timers) {
				window.clearTimeout(timer);
			}
		};
	}, [phase, rarity, unusual]);
	return { finish: () => setPhase("done"), phase };
}

// What this browser keeps for Hold the Beat (#210): the presses of the round
// that runs, so a reload or a second tab does not lose them, and the sound
// delay of this device.
import type { RhythmPress } from "@hype/contracts/rhythm-rules";
import { useSyncExternalStore } from "react";

const ROUND_KEY = "hype:rhythm-round";
const DELAY_KEY = "hype:rhythm-delay";

export const DELAY_MAX = 400;
export const DELAY_STEP = 10;

interface Kept {
	id: string;
	presses: RhythmPress[];
}

/** Without storage (private mode) the presses live as long as the page. */
let memory: Kept | null = null;

function readRound(): Kept | null {
	try {
		const text = localStorage.getItem(ROUND_KEY);
		return text ? (JSON.parse(text) as Kept) : memory;
	} catch {
		return memory;
	}
}

function writeRound(kept: Kept) {
	memory = kept;
	try {
		localStorage.setItem(ROUND_KEY, JSON.stringify(kept));
	} catch {
		// Kept in memory.
	}
}

/** The presses of a round; null when it is not played in this browser. */
export function keptPresses(id: string): RhythmPress[] | null {
	const kept = readRound();
	return kept?.id === id ? kept.presses : null;
}

/** This browser plays the round, also when no key is pressed in it. */
export function keepRound(id: string) {
	if (!keptPresses(id)) {
		writeRound({ id, presses: [] });
	}
}

export function keepPress(id: string, press: RhythmPress) {
	writeRound({ id, presses: [...(keptPresses(id) ?? []), press] });
}

export function forgetRound() {
	memory = null;
	try {
		localStorage.removeItem(ROUND_KEY);
	} catch {
		// Nothing was kept.
	}
}

/* ------------------------------- sound delay ------------------------------ */

const listeners = new Set<() => void>();

/** A whole step from 0 to DELAY_MAX. */
export const delayOf = (value: number): number =>
	Number.isFinite(value)
		? Math.min(
				DELAY_MAX,
				Math.max(0, Math.round(value / DELAY_STEP) * DELAY_STEP)
			)
		: 0;

let chosen: number | null = null;

function readDelay(): number {
	if (chosen === null) {
		try {
			chosen = delayOf(Number(localStorage.getItem(DELAY_KEY)));
		} catch {
			chosen = 0;
		}
	}
	return chosen;
}

export function setRhythmDelay(value: number) {
	chosen = delayOf(value);
	try {
		localStorage.setItem(DELAY_KEY, String(chosen));
	} catch {
		// It holds until the page is closed.
	}
	for (const listener of listeners) {
		listener();
	}
}

function subscribe(listener: () => void) {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

const noDelay = () => 0;

/** How many milliseconds later this device plays its sound. */
export const useRhythmDelay = (): number =>
	useSyncExternalStore(subscribe, readDelay, noDelay);

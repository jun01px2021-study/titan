/**
 * What Smissmas Sleigh Run sounds like: TF2's own sounds (lib/tf2-sounds.ts)
 * for what happened between two pictures. The player's sound setting decides
 * whether any of it is heard.
 */
import type { SleighEvent } from "@hype/contracts/sleigh-state";

import type { Tf2Sound } from "@/lib/tf2-sounds";

/** One higher for every step of the combo. */
const JINGLES: readonly Tf2Sound[] = [
	"jingle-1",
	"jingle-2",
	"jingle-3",
	"jingle-4",
	"jingle-5",
];

const PICKUPS: Readonly<Record<string, Tf2Sound>> = {
	boost: "speed-boost",
	gift: "gift-pickup",
	sack: "gift-pickup",
	shield: "bubble-shield",
	star: "double-score",
};

const HURTS: Readonly<Record<string, Tf2Sound>> = {
	rocket: "explosion",
	stack: "barn-hit",
	thief: "robot-break-1",
	tower: "barn-hit",
};

/** The sounds to have ready before the first chimney. */
export const FIRST_SOUNDS: readonly Tf2Sound[] = [
	...JINGLES,
	"gift-drop",
	"gift-pickup",
	"gift-wrap",
	"sleigh-bells-1",
	"wind-gust",
];

/** Least milliseconds between two of the same sound. */
const GAP_MS = 90;

function landSound(
	{ grade }: SleighEvent & { kind: "land" },
	times: number
): Tf2Sound | null {
	if (grade === "perfect") {
		return JINGLES[Math.min(JINGLES.length, times) - 1] ?? "jingle-1";
	}
	if (grade === "hit") {
		return "gift-drop";
	}
	return grade === "wrong" ? "crop-hit" : null;
}

/** What one event sounds like; `times` is the combo it happened in. */
export function soundOf(event: SleighEvent, times: number): Tf2Sound | null {
	switch (event.kind) {
		case "burst":
			return "explosion";
		case "combo":
			return "sleigh-bells-2";
		case "dash":
			return "sleigh-bells-3";
		case "drop":
			return "gift-wrap";
		case "empty":
			return "barn-warning";
		case "fire":
			return "sentry-rocket";
		case "hurt":
			return HURTS[event.by] ?? "barn-hit";
		case "land":
			return landSound(event, times);
		case "lost":
			return "wave-lost";
		case "pickup":
			return PICKUPS[event.what] ?? "gift-pickup";
		case "ram":
			return "robot-break-2";
		case "shield":
			return "shield-break";
		case "steal":
			return "raid";
		case "tree":
			return "holiday-crate";
		default:
			return null;
	}
}

/** Plays the sounds of events, but none on the heels of itself. */
export function createSleighSounds(play: (sound: Tf2Sound) => unknown) {
	const last = new Map<Tf2Sound, number>();
	return (events: readonly SleighEvent[], times: number, now: number) => {
		for (const event of events) {
			const sound = soundOf(event, times);
			if (sound && now - (last.get(sound) ?? -1e6) >= GAP_MS) {
				last.set(sound, now);
				play(sound);
			}
		}
	};
}

// The live side of a round of Hold the Beat (#210): what each press was worth,
// for the page to show at once. The server works out the real result from the
// same presses with the same code (@hype/contracts/rhythm-rules).
import type { RhythmSong } from "@hype/contracts/rhythm";
import {
	RHYTHM_GOOD_MS,
	RHYTHM_LEAD_MS,
	RHYTHM_MAX_PRESSES,
	RHYTHM_ROUND_MS,
	type RhythmCounts,
	type RhythmGrade,
	type RhythmPress,
	rhythmGrade,
	rhythmMatcher,
} from "@hype/contracts/rhythm-rules";
import type { Tf2Sound } from "@/lib/tf2-sounds";

/** The lanes from left to right: what comes down in them and how it sounds. */
export const LANES = [
	{ arrow: "Left", name: "Pan", sound: "crop-hit" },
	{ arrow: "Down", name: "Bongos", sound: "reel-stop" },
	{ arrow: "Up", name: "Boom box", sound: "build" },
	{ arrow: "Right", name: "Gong", sound: "repair" },
] as const satisfies readonly {
	arrow: string;
	name: string;
	sound: Tf2Sound;
}[];

/** The beat under the notes. */
const BEAT_SOUND = "grenade-shot";
export const RHYTHM_SOUNDS: Tf2Sound[] = [
	BEAT_SOUND,
	...LANES.map(({ sound }) => sound),
];

/** Beats that count in before the first note. */
export const COUNT_IN = 4;

export const beatMs = ({ bpm }: Pick<RhythmSong, "bpm">) => 60_000 / bpm;

const LANE_OF = new Map([
	["d", 0],
	["f", 1],
	["j", 2],
	["k", 3],
	["arrowleft", 0],
	["arrowdown", 1],
	["arrowup", 2],
	["arrowright", 3],
	// The same places on a keyboard with other letters.
	["KeyD", 0],
	["KeyF", 1],
	["KeyJ", 2],
	["KeyK", 3],
]);

/** The lane of a key, or null. */
export const laneOf = ({
	code,
	key,
}: Pick<KeyboardEvent, "code" | "key">): number | null =>
	LANE_OF.get(key.toLowerCase()) ?? LANE_OF.get(code) ?? null;

/** Whether a press counts: warming up before the first note does not. */
export const pressCounts = (at: number): boolean =>
	at >= RHYTHM_LEAD_MS - 2 * RHYTHM_GOOD_MS && at <= RHYTHM_ROUND_MS;

export interface RunTally extends RhythmCounts {
	/** Notes hit one after the other. */
	streak: number;
}

/**
 * A round while it is played. `press` and `pass` go in by time. `earlier` are
 * the presses from before the page was loaded again.
 */
export function rhythmRun(
	{ notes }: RhythmSong,
	earlier: readonly RhythmPress[] = []
) {
	const match = rhythmMatcher(notes);
	const hit = new Set<number>();
	let tally: RunTally = { extra: 0, good: 0, missed: 0, perfect: 0, streak: 0 };
	let presses = 0;
	let next = 0;

	/** Counts the notes nobody can hit any more at `at`. */
	const pass = (at: number): RunTally => {
		let missed = 0;
		while (
			(notes[next]?.at ?? Number.POSITIVE_INFINITY) <
			at - RHYTHM_GOOD_MS
		) {
			missed += hit.has(next) ? 0 : 1;
			next += 1;
		}
		if (missed > 0) {
			tally = { ...tally, missed: tally.missed + missed, streak: 0 };
		}
		return tally;
	};

	/** What a press was worth; null when no more presses are read. */
	const press = (one: RhythmPress): RhythmGrade | null => {
		if (presses >= RHYTHM_MAX_PRESSES) {
			return null;
		}
		presses += 1;
		pass(one.at);
		const found = match(one);
		if (!found) {
			tally = { ...tally, extra: tally.extra + 1, streak: 0 };
			return "missed";
		}
		hit.add(found.index);
		const grade = rhythmGrade(found.offset);
		const kind = grade === "perfect" ? "perfect" : "good";
		tally = {
			...tally,
			[kind]: tally[kind] + 1,
			streak: tally.streak + 1,
		};
		return grade;
	};

	for (const one of earlier) {
		press(one);
	}
	return {
		isHit: (index: number) => hit.has(index),
		pass,
		press,
		tally: () => tally,
	};
}

export type RhythmRun = ReturnType<typeof rhythmRun>;

export interface TrackSound {
	at: number;
	sound: Tf2Sound;
	volume: number;
}

/** Everything that is heard: the count, a beat all through, and the notes. */
export function rhythmTrack(song: RhythmSong): TrackSound[] {
	const beat = beatMs(song);
	const end = song.notes.at(-1)?.at ?? RHYTHM_LEAD_MS;
	const beats: TrackSound[] = [];
	for (let n = -COUNT_IN; RHYTHM_LEAD_MS + n * beat <= end + 1; n += 1) {
		beats.push({
			at: RHYTHM_LEAD_MS + n * beat,
			sound: BEAT_SOUND,
			volume: n % 4 === 0 ? 0.8 : 0.45,
		});
	}
	const notes = song.notes.map(({ at, lane }) => ({
		at,
		sound: LANES[lane]?.sound ?? BEAT_SOUND,
		volume: 0.9,
	}));
	return [...beats, ...notes].sort((a, b) => a.at - b.at);
}

/** The usual offset of the hits, or null without any. */
export function usualOffset(
	offsets: readonly (number | null)[]
): number | null {
	const hits = offsets.filter((offset) => offset !== null);
	return hits.sort((a, b) => a - b)[Math.floor(hits.length / 2)] ?? null;
}

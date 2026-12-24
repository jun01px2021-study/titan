// The cut of a video: how long it may be, which frames it takes, the best
// moment picked by how much moves, and how good the file can be and still fit
// the upload limit. Pure functions, all in milliseconds; the window itself
// uses the maths of the sound cut (lib/audio/selection).
import { MEDIA_UPLOAD_LIMITS } from "@hype/contracts/media-uploads";

import {
	clampSelection,
	type Selection,
	type SelectionLimits,
} from "@/lib/audio/selection";

export interface ClipRules {
	/** Longest cut. */
	maxMs: number;
	/** Shortest cut. */
	minMs: number;
	/** How long the first cut is. */
	startMs: number;
}

/** A clip that shows a submission: a taunt, a sound, a kill effect. */
export const CLIP_RULES: ClipRules = {
	maxMs: 10_000,
	minMs: 500,
	startMs: 6000,
};

/** A moving emote or spray: every frame of it ends up in the game's memory. */
export const SPRITE_RULES: ClipRules = {
	maxMs: 3000,
	minMs: 200,
	startMs: 2000,
};

/** The file may be this large: the upload limit of a moving picture, less a
 * little room for its headers. */
export const CLIP_MAX_BYTES = MEDIA_UPLOAD_LIMITS.animatedBytes - 64 * 1024;

export const clipLimits = (
	rules: ClipRules,
	totalMs: number
): SelectionLimits => ({
	max: rules.maxMs,
	min: rules.minMs,
	total: Math.floor(totalMs),
});

/** The first cut: from the start, as long as the kind likes it. */
export const firstCut = (rules: ClipRules, totalMs: number): Selection =>
	clampSelection(
		{ length: rules.startMs, start: 0 },
		clipLimits(rules, totalMs)
	);

/** When to take each frame: the middle of its share of the cut. */
export function frameTimes(cut: Selection, fps: number): number[] {
	const count = Math.max(1, Math.round((cut.length * fps) / 1000));
	const step = cut.length / count;
	return Array.from({ length: count }, (_, i) => cut.start + (i + 0.5) * step);
}

/* ------------------------------ the best part ------------------------------ */

/** Frames looked at to find the best part, whatever the length. */
const MOTION_SAMPLES = 72;
/** Closer together than this says nothing more. */
const MOTION_STEP_MS = 250;

/** When to look at the video for the best part. */
export function motionTimes(totalMs: number): number[] {
	const count = Math.max(
		2,
		Math.min(MOTION_SAMPLES, Math.floor(totalMs / MOTION_STEP_MS))
	);
	return Array.from({ length: count }, (_, i) => ((i + 0.5) * totalMs) / count);
}

/** How different two small RGBA frames are, 0 (the same) to 255. */
export function frameDifference(
	a: Uint8ClampedArray,
	b: Uint8ClampedArray
): number {
	const length = Math.min(a.length, b.length);
	if (length < 4) {
		return 0;
	}
	let sum = 0;
	for (let i = 0; i < length; i += 4) {
		sum +=
			Math.abs((a[i] ?? 0) - (b[i] ?? 0)) +
			Math.abs((a[i + 1] ?? 0) - (b[i + 1] ?? 0)) +
			Math.abs((a[i + 2] ?? 0) - (b[i + 2] ?? 0));
	}
	return sum / ((length / 4) * 3);
}

/**
 * The window with the most movement. `motion[i]` is the change between the
 * frames `times[i]` and `times[i + 1]`. One hard cut of the film counts as at
 * most three times the usual change, so a scene change alone does not win.
 * The earliest window wins a tie, so a still video starts at its start.
 */
export function bestCut(
	times: readonly number[],
	motion: readonly number[],
	length: number,
	limits: SelectionLimits
): Selection {
	const first = clampSelection({ length, start: 0 }, limits);
	const usual =
		motion.reduce((sum, value) => sum + value, 0) / Math.max(1, motion.length);
	const cap = usual * 3;
	const moments = motion.map((value, i) => ({
		at: ((times[i] ?? 0) + (times[i + 1] ?? times[i] ?? 0)) / 2,
		value: Math.min(value, cap),
	}));
	const scoreOf = (start: number) =>
		moments.reduce(
			(sum, moment) =>
				moment.at >= start && moment.at < start + first.length
					? sum + moment.value
					: sum,
			0
		);
	let best = first;
	let bestScore = scoreOf(0);
	for (const { at } of moments) {
		// A little run-up, so the movement does not begin on the first frame.
		const cut = clampSelection(
			{ length: first.length, start: at - first.length * 0.1 },
			limits
		);
		const score = scoreOf(cut.start);
		if (score > bestScore * 1.001) {
			best = cut;
			bestScore = score;
		}
	}
	return best;
}

/* ------------------------------- fitting ------------------------------- */

/** One way to write the file; lower ones are smaller. */
export interface Rung {
	fps: number;
	/** Not used for a GIF. */
	quality: number;
	/** Of the chosen size. */
	scale: number;
}

export const WEBP_RUNGS: readonly Rung[] = [
	{ fps: 15, quality: 0.82, scale: 1 },
	{ fps: 15, quality: 0.68, scale: 1 },
	{ fps: 12, quality: 0.6, scale: 0.85 },
	{ fps: 10, quality: 0.5, scale: 0.7 },
	{ fps: 8, quality: 0.4, scale: 0.55 },
];

/** GIF frames are much larger, so these go down faster. */
export const GIF_RUNGS: readonly Rung[] = [
	{ fps: 12, quality: 1, scale: 1 },
	{ fps: 10, quality: 1, scale: 0.75 },
	{ fps: 8, quality: 1, scale: 0.6 },
	{ fps: 8, quality: 1, scale: 0.45 },
	{ fps: 6, quality: 1, scale: 0.35 },
];

/** Room for frames that turn out larger than the ones tried. */
const GUESS_MARGIN = 1.12;

/** What the whole cut would take, from a few frames that were tried. */
export function guessBytes(
	tried: readonly number[],
	cut: Selection,
	fps: number
): number {
	if (tried.length === 0) {
		return 0;
	}
	const mean = tried.reduce((sum, bytes) => sum + bytes, 0) / tried.length;
	return Math.round(mean * frameTimes(cut, fps).length * GUESS_MARGIN);
}

/** How many frames are tried to guess the size: a few, spread out. */
export function trialTimes(cut: Selection): number[] {
	const count = Math.min(5, frameTimes(cut, 10).length);
	return Array.from(
		{ length: count },
		(_, i) => cut.start + ((i + 0.5) * cut.length) / count
	);
}

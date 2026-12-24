// Finds the best part of a video for the player: looks at small frames all
// along it and picks the window where the most moves (clip.ts has the maths).
import type { Selection } from "@/lib/audio/selection";

import {
	bestCut,
	type ClipRules,
	clipLimits,
	frameDifference,
	motionTimes,
} from "./clip";
import { type StudioSource, withSource } from "./source";

/** Small enough that noise in the picture does not count as movement. */
const LOOK = { height: 18, width: 32 };

/** The liveliest cut of `length` milliseconds. */
export async function findBestCut(
	source: StudioSource,
	rules: ClipRules,
	length: number,
	signal?: AbortSignal
): Promise<Selection> {
	const limits = clipLimits(rules, source.durationMs);
	const canvas = document.createElement("canvas");
	canvas.width = LOOK.width;
	canvas.height = LOOK.height;
	const context = canvas.getContext("2d", { willReadFrequently: true });
	if (!context || source.durationMs <= length) {
		return bestCut([], [], length, limits);
	}
	const times = motionTimes(source.durationMs);
	const motion: number[] = [];
	await withSource(source, async () => {
		let before: Uint8ClampedArray | null = null;
		for (const at of times) {
			// biome-ignore lint/performance/noAwaitInLoops: a video shows one moment at a time
			const image = await source.frameAt(at, signal);
			context.drawImage(image, 0, 0, LOOK.width, LOOK.height);
			const { data } = context.getImageData(0, 0, LOOK.width, LOOK.height);
			if (before) {
				motion.push(frameDifference(before, data));
			}
			before = data;
		}
	});
	return bestCut(times, motion, length, limits);
}

// Makes filmed frames repeat without a jump (render-wardrobe-art.ts).

/** One picture: straight RGBA. */
export interface Frame {
	data: Buffer;
	height: number;
	width: number;
}

/** The shortest loop worth keeping, in seconds. */
const SHORTEST = 2;
/** A loop's end may differ from its start by this many ordinary steps. */
const SEAM = 1.25;
/** Compares every so many pixels. */
const SPARSE = 7;

/** How different two frames look: their light and cover, on black. */
function difference(a: Frame, b: Frame): number {
	let sum = 0;
	for (let i = 0; i < a.data.length; i += 4 * SPARSE) {
		const coverA = a.data[i + 3] ?? 0;
		const coverB = b.data[i + 3] ?? 0;
		sum +=
			Math.abs(coverA - coverB) +
			Math.abs((a.data[i] ?? 0) * coverA - (b.data[i] ?? 0) * coverB) / 255;
	}
	return sum;
}

/**
 * The shortest run of the frames whose next frame looks like its first, so it
 * repeats without a jump. A dance repeats its steps many times in TF2's clip.
 * All the frames when no run does.
 */
export function bestLoop(frames: Frame[], fps: number): Frame[] {
	const steps = frames
		.slice(1)
		.map((frame, i) => difference(frames[i] as Frame, frame));
	const step = steps.reduce((sum, d) => sum + d, 0) / (steps.length || 1);
	for (
		let length = Math.round(SHORTEST * fps);
		length < frames.length - 1;
		length += 1
	) {
		let best = { at: 0, seam: Number.POSITIVE_INFINITY };
		for (let at = 0; at + length < frames.length; at += 1) {
			const seam = difference(
				frames[at] as Frame,
				frames[at + length] as Frame
			);
			if (seam < best.seam) {
				best = { at, seam };
			}
		}
		// The frame after the last one is the first again: no step at all.
		if (best.seam < step * (SEAM - 1)) {
			return frames.slice(best.at, best.at + length);
		}
	}
	return frames;
}

/** Fades the last `extra` frames into the first ones and drops them. */
export function crossFade(frames: Frame[], extra: number): Frame[] {
	const kept = frames.slice(0, frames.length - extra);
	return kept.map((frame, i) => {
		const late = frames[kept.length + i];
		if (i >= extra || !late) {
			return frame;
		}
		const share = (i + 1) / (extra + 1);
		const data = Buffer.alloc(frame.data.length);
		for (let p = 0; p < data.length; p += 4) {
			const mine = ((frame.data[p + 3] ?? 0) / 255) * share;
			const theirs = ((late.data[p + 3] ?? 0) / 255) * (1 - share);
			const cover = mine + theirs;
			for (let c = 0; c < 3; c += 1) {
				data[p + c] =
					cover > 0
						? Math.round(
								((frame.data[p + c] ?? 0) * mine +
									(late.data[p + c] ?? 0) * theirs) /
									cover
							)
						: 0;
			}
			data[p + 3] = Math.round(cover * 255);
		}
		return { ...frame, data };
	});
}

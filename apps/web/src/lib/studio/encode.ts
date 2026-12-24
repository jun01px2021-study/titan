// Writes the files the Workshop studio makes, in the player's browser: a still
// PNG, or a moving picture cut from a video. A cut is an animated WebP; a
// browser that cannot write WebP (Safari) gets a GIF. A few frames are tried
// first to pick the best quality that fits the upload limit.
import { createGifWriter } from "@hype/tf-stage";

import { yieldToBrowser } from "@/lib/audio/peaks";
import type { Selection } from "@/lib/audio/selection";
import { PictureError } from "@/lib/picture-error";
import {
	frameTimes,
	GIF_RUNGS,
	guessBytes,
	type Rung,
	trialTimes,
	WEBP_RUNGS,
} from "./clip";
import { type Crop, drawPlan, type Size, scaled } from "./crop";
import { outputName } from "./files";
import { type StudioSource, withSource } from "./source";
import { animatedWebp } from "./webp-anim";

const NO_CANVAS =
	"This browser cannot make pictures here. Try a current Chrome, Edge, Firefox or Safari.";
const TOO_LARGE =
	"This cut does not fit the upload limit, even at the lowest quality. Make it shorter and try again.";

/** Draws a frame of the source by the crop, over nothing. */
export function drawFrame(
	context: CanvasRenderingContext2D,
	image: CanvasImageSource,
	source: Size,
	out: Size,
	crop: Crop
): void {
	const { from, to } = drawPlan(source, out, crop);
	context.clearRect(0, 0, out.width, out.height);
	context.imageSmoothingQuality = "high";
	context.drawImage(
		image,
		from.x,
		from.y,
		from.width,
		from.height,
		to.x,
		to.y,
		to.width,
		to.height
	);
}

export interface Sheet {
	canvas: HTMLCanvasElement;
	context: CanvasRenderingContext2D;
	free: () => void;
}

/** A canvas to draw a file on. Free it when done. */
export function sheetOf({ height, width }: Size): Sheet {
	const canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	const context = canvas.getContext("2d", { willReadFrequently: true });
	if (!context) {
		throw new PictureError(NO_CANVAS);
	}
	return {
		canvas,
		context,
		free: () => {
			// An iPhone counts every canvas until it is made small.
			canvas.width = 0;
			canvas.height = 0;
		},
	};
}

const blobOf = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
	new Promise<Blob>((resolve, reject) =>
		canvas.toBlob(
			(blob) => (blob ? resolve(blob) : reject(new PictureError(NO_CANVAS))),
			type,
			quality
		)
	);

let webpWriter: Promise<boolean> | null = null;

/** Whether this browser can save a canvas as WebP. */
function writesWebp(): Promise<boolean> {
	webpWriter ??= (async () => {
		const sheet = sheetOf({ height: 1, width: 1 });
		try {
			return (await blobOf(sheet.canvas, "image/webp")).type === "image/webp";
		} finally {
			sheet.free();
		}
	})().catch(() => false);
	return webpWriter;
}

/** Saves what a canvas shows as a PNG file named after its source. */
export async function pngOf(
	canvas: HTMLCanvasElement,
	sourceName: string
): Promise<File> {
	const blob = await blobOf(canvas, "image/png");
	return new File([blob], outputName(sourceName, "png"), { type: "image/png" });
}

export interface StillOptions {
	/** The moment of a video or moving picture. */
	atMs: number;
	crop: Crop;
	out: Size;
	signal?: AbortSignal;
	source: StudioSource;
}

/** One frame as a PNG. */
export async function makeStill(options: StillOptions): Promise<File> {
	const { atMs, crop, out, signal, source } = options;
	const sheet = sheetOf(out);
	try {
		return await withSource(source, async () => {
			const image = await source.frameAt(atMs, signal);
			drawFrame(sheet.context, image, source, out, crop);
			return await pngOf(sheet.canvas, source.name);
		});
	} finally {
		sheet.free();
	}
}

export interface ClipOptions {
	crop: Crop;
	cut: Selection;
	maxBytes: number;
	/** How far it is, 0 to 1. */
	onProgress?: (fraction: number) => void;
	out: Size;
	signal?: AbortSignal;
	source: StudioSource;
}

/** Collects frames and writes the file. */
interface ClipWriter {
	add: (sheet: Sheet, ms: number) => Promise<void>;
	/** Bytes so far. */
	bytes: () => number;
	finish: () => Blob;
}

type OpenWriter = (size: Size, rung: Rung) => ClipWriter;

function webpWriterOf(size: Size, rung: Rung): ClipWriter {
	const frames: { bytes: Uint8Array; ms: number }[] = [];
	let total = 0;
	return {
		async add({ canvas }, ms) {
			const still = await blobOf(canvas, "image/webp", rung.quality);
			frames.push({ bytes: new Uint8Array(await still.arrayBuffer()), ms });
			total += still.size;
		},
		bytes: () => total,
		finish: () =>
			new Blob([animatedWebp(frames, size.width, size.height)], {
				type: "image/webp",
			}),
	};
}

function gifWriterOf(size: Size, rung: Rung): ClipWriter {
	const writer = createGifWriter(size.width, size.height, 1 / rung.fps, {
		seeThrough: true,
	});
	return {
		async add({ context }) {
			writer.add(context.getImageData(0, 0, size.width, size.height).data);
			// Each frame is work for the page's own thread: let it breathe.
			await yieldToBrowser();
		},
		bytes: writer.bytes,
		finish: writer.finish,
	};
}

/** Draws and adds the frames of these moments. */
async function addFrames(
	options: ClipOptions,
	rung: Rung,
	open: OpenWriter,
	times: readonly number[],
	each?: (done: number, bytes: number) => boolean
): Promise<ClipWriter | null> {
	const { crop, cut, out, signal, source } = options;
	const size = scaled(out, rung.scale);
	const sheet = sheetOf(size);
	const writer = open(size, rung);
	const ms = cut.length / frameTimes(cut, rung.fps).length;
	try {
		for (const [done, at] of times.entries()) {
			// biome-ignore lint/performance/noAwaitInLoops: a video shows one moment at a time
			const image = await source.frameAt(at, signal);
			drawFrame(sheet.context, image, source, size, crop);
			await writer.add(sheet, ms);
			signal?.throwIfAborted();
			if (each && !each(done + 1, writer.bytes())) {
				return null;
			}
		}
		return writer;
	} finally {
		sheet.free();
	}
}

/** The first rung whose guess fits, or the last one. */
async function pickRung(
	options: ClipOptions,
	rungs: readonly Rung[],
	open: OpenWriter
): Promise<number> {
	const { cut, maxBytes } = options;
	const times = trialTimes(cut);
	for (const [index, rung] of rungs.entries()) {
		// biome-ignore lint/performance/noAwaitInLoops: a smaller size is tried only when this one is too large
		const tried = await addFrames(options, rung, open, times);
		const mean = (tried?.bytes() ?? 0) / times.length;
		if (guessBytes([mean], cut, rung.fps) <= maxBytes) {
			return index;
		}
	}
	return rungs.length - 1;
}

/** The cut as a moving picture that fits `maxBytes`, or a PictureError that
 * says what to do. */
export async function makeClip(options: ClipOptions): Promise<File> {
	const { cut, maxBytes, onProgress, source } = options;
	const webp = await writesWebp();
	const rungs = webp ? WEBP_RUNGS : GIF_RUNGS;
	const open = webp ? webpWriterOf : gifWriterOf;
	return await withSource(source, async () => {
		onProgress?.(0);
		const first = await pickRung(options, rungs, open);
		for (const rung of rungs.slice(first)) {
			const times = frameTimes(cut, rung.fps);
			// biome-ignore lint/performance/noAwaitInLoops: the next quality is tried only when this one turned out too large
			const writer = await addFrames(
				options,
				rung,
				open,
				times,
				(done, bytes) => {
					onProgress?.(done / times.length);
					return bytes <= maxBytes;
				}
			);
			const blob = writer?.finish();
			if (blob && blob.size <= maxBytes) {
				return new File(
					[blob],
					outputName(source.name, webp ? "webp" : "gif"),
					{ type: blob.type }
				);
			}
		}
		throw new PictureError(TOO_LARGE);
	});
}

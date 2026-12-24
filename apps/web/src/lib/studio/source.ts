// A file opened in the Workshop studio: a picture, a moving picture or a
// video, all read the same way, one frame at a time. Everything happens in
// the player's browser; nothing is sent anywhere.
import { PictureError } from "@/lib/picture-error";
import type { Size } from "./crop";
import { checkSource, HEAD_BYTES, type SourceKind } from "./files";

/** A video that shows nothing for this long will not open here. */
const OPEN_MS = 20_000;
const SEEK_MS = 10_000;
/** Past the end of any video: asks a recording without a length for it. */
const FAR_AHEAD = 1e7;

const CANNOT_READ =
	"Your browser cannot open that picture. Save it as a PNG or JPG and try again.";
const CANNOT_PLAY =
	"Your browser cannot play that video. Save it as an MP4 (H.264) and try again.";
const NO_PICTURE = "That video has no picture, only sound.";
const FIRST_FRAME_ONLY =
	"This browser reads only the first frame of a moving picture. Use a video of it, or open the studio in a current Chrome, Edge or Firefox.";

export interface StudioSource extends Size {
	close: () => void;
	/** 0 for a still picture. */
	durationMs: number;
	/** The picture at this moment. Good until the next call. */
	frameAt: (ms: number, signal?: AbortSignal) => Promise<CanvasImageSource>;
	kind: SourceKind;
	/** Held while the file is cut or searched, so the preview keeps off it. */
	locked: boolean;
	name: string;
	/** Something the player should know about how it was opened. */
	note: string | null;
	/** The playing element of a video: the preview shows it live. */
	video: HTMLVideoElement | null;
}

/** Waits for one of the element's events. */
function eventOf(
	video: HTMLVideoElement,
	name: "loadedmetadata" | "seeked",
	within: number,
	signal?: AbortSignal
): Promise<void> {
	return new Promise((resolve, reject) => {
		const end = (finish: () => void) => {
			clearTimeout(timer);
			video.removeEventListener(name, arrived);
			video.removeEventListener("error", failed);
			signal?.removeEventListener("abort", stopped);
			finish();
		};
		const arrived = () => end(resolve);
		const failed = () => end(() => reject(new PictureError(CANNOT_PLAY)));
		const stopped = () => end(() => reject(signal?.reason));
		const timer = setTimeout(failed, within);
		video.addEventListener(name, arrived);
		video.addEventListener("error", failed);
		signal?.addEventListener("abort", stopped);
	});
}

async function seek(
	video: HTMLVideoElement,
	seconds: number,
	signal?: AbortSignal
): Promise<void> {
	signal?.throwIfAborted();
	let arrived = eventOf(video, "seeked", SEEK_MS, signal);
	video.currentTime = seconds;
	await arrived;
	// That may have been the end of an older move; wait for this one.
	while (video.seeking) {
		arrived = eventOf(video, "seeked", SEEK_MS, signal);
		// biome-ignore lint/performance/noAwaitInLoops: each wait is for the next event
		await arrived;
	}
}

async function openVideo(file: File): Promise<StudioSource> {
	const address = URL.createObjectURL(file);
	const video = document.createElement("video");
	video.muted = true;
	video.playsInline = true;
	video.preload = "auto";
	const close = () => {
		video.pause();
		video.removeAttribute("src");
		video.load();
		video.remove();
		URL.revokeObjectURL(address);
	};
	try {
		const opened = eventOf(video, "loadedmetadata", OPEN_MS);
		video.src = address;
		await opened;
		if (!(video.videoWidth && video.videoHeight)) {
			throw new PictureError(NO_PICTURE);
		}
		if (!Number.isFinite(video.duration)) {
			// A browser recording does not say how long it is until its end.
			await seek(video, FAR_AHEAD);
		}
		await seek(video, 0);
		if (!(Number.isFinite(video.duration) && video.duration > 0)) {
			throw new PictureError(CANNOT_PLAY);
		}
	} catch (error) {
		close();
		throw error;
	}
	const { duration } = video;
	return {
		close,
		durationMs: Math.floor(duration * 1000),
		async frameAt(ms, signal) {
			video.pause();
			// Not the very end: some browsers show nothing there.
			const last = Math.max(0, duration - 0.02);
			await seek(video, Math.min(last, Math.max(0, ms / 1000)), signal);
			return video;
		},
		height: video.videoHeight,
		kind: "video",
		locked: false,
		name: file.name,
		note: null,
		video,
		width: video.videoWidth,
	};
}

async function openStill(
	file: File,
	note: string | null = null
): Promise<StudioSource> {
	const picture = await createImageBitmap(file).catch((cause: unknown) => {
		throw new PictureError(CANNOT_READ, { cause });
	});
	return {
		close: () => picture.close(),
		durationMs: 0,
		frameAt: () => Promise.resolve(picture),
		height: picture.height,
		kind: "still",
		locked: false,
		name: file.name,
		note,
		video: null,
		width: picture.width,
	};
}

/** A frame that says it shows for this long or less is shown for 100 ms, as
 * browsers do. */
const SHORTEST_MS = 10;
const SHORT_BECOMES_MS = 100;

/** Which frame shows at this moment, from when each one ends. */
export function frameIndexAt(ends: readonly number[], ms: number): number {
	const found = ends.findIndex((end) => ms < end);
	return found === -1 ? Math.max(0, ends.length - 1) : found;
}

/** When each frame ends, from how long each one says it shows. */
export function frameEnds(lengths: readonly number[]): number[] {
	let at = 0;
	return lengths.map((ms) => {
		at += ms <= SHORTEST_MS ? SHORT_BECOMES_MS : ms;
		return at;
	});
}

/** A GIF or an animated WebP, frame by frame, where the browser can. */
async function openMoving(file: File, type: string): Promise<StudioSource> {
	if (
		typeof ImageDecoder === "undefined" ||
		!(await ImageDecoder.isTypeSupported(type))
	) {
		return openStill(file, FIRST_FRAME_ONLY);
	}
	const decoder = new ImageDecoder({ data: await file.arrayBuffer(), type });
	const lengths: number[] = [];
	let shown: { image: VideoFrame; index: number } | null = null;
	const close = () => {
		shown?.image.close();
		shown = null;
		decoder.close();
	};
	const show = async (index: number): Promise<VideoFrame> => {
		if (shown?.index === index) {
			return shown.image;
		}
		const { image } = await decoder.decode({ frameIndex: index });
		shown?.image.close();
		shown = { image, index };
		return image;
	};
	let first: VideoFrame;
	try {
		await decoder.tracks.ready;
		await decoder.completed;
		const count = decoder.tracks.selectedTrack?.frameCount ?? 1;
		for (let index = 0; index < count; index += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: one decoded frame at a time keeps a large picture out of memory
			const { duration } = await show(index);
			lengths.push((duration ?? 0) / 1000);
		}
		first = await show(0);
	} catch (cause) {
		close();
		throw new PictureError(CANNOT_READ, { cause });
	}
	const height = first.displayHeight;
	const width = first.displayWidth;
	if (lengths.length < 2) {
		close();
		return openStill(file);
	}
	const ends = frameEnds(lengths);
	return {
		close,
		durationMs: Math.floor(ends.at(-1) ?? 0),
		async frameAt(ms, signal) {
			signal?.throwIfAborted();
			return await show(frameIndexAt(ends, ms));
		},
		height,
		kind: "moving",
		locked: false,
		name: file.name,
		note: null,
		video: null,
		width,
	};
}

const GIF_FIRST = 0x47;

/** Opens a file, or rejects with a {@link PictureError} that says why not. */
export async function openSource(
	file: File,
	takesVideo: boolean
): Promise<StudioSource> {
	const head = new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer());
	const checked = checkSource(file, head, takesVideo);
	if ("problem" in checked) {
		throw new PictureError(checked.problem);
	}
	if (checked.kind === "video") {
		return await openVideo(file);
	}
	if (checked.kind === "moving") {
		return await openMoving(
			file,
			head[0] === GIF_FIRST ? "image/gif" : "image/webp"
		);
	}
	return await openStill(file);
}

/** The last work each file has in line. */
const lines = new WeakMap<StudioSource, Promise<unknown>>();

/**
 * Runs work that moves through the file, with the preview kept off it. One at
 * a time: a preview's still made during a cut would move the video under it.
 * Never call it from inside such work.
 */
export function withSource<T>(
	source: StudioSource,
	work: () => Promise<T>
): Promise<T> {
	const mine = (lines.get(source) ?? Promise.resolve()).then(async () => {
		source.locked = true;
		try {
			return await work();
		} finally {
			source.locked = false;
		}
	});
	// Work that failed or was stopped does not hold up the next.
	lines.set(
		source,
		mine.catch(() => undefined)
	);
	return mine;
}

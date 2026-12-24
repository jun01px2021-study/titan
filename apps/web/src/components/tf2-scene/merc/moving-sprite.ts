/**
 * A moving emote's picture as a texture. Its picture is a GIF, and the game's
 * own sprite has the same frames: titan-effects shows it with the material's
 * AnimatedTexture proxy at 30 frames a second, whatever the GIF says.
 */

import type * as Three from "three";

/** `animatedTextureFrameRate` of every moving emote's material. */
const FRAME_RATE = 30;
/** More frames than any emote has (Kaboom: 79), so a picture stays small. */
const MOST_FRAMES = 160;

export interface MovingSprite {
	dispose: () => void;
	/** Shows the frame of `seconds` since the scene started. */
	show: (seconds: number) => void;
	texture: Three.Texture;
}

/** The frame the game shows after `seconds`. */
export function movingFrameAt(seconds: number, count: number): number {
	return count < 2 ? 0 : Math.floor(Math.max(seconds, 0) * FRAME_RATE) % count;
}

/**
 * One side of the game's texture for a picture of `size` pixels: a texture's
 * sides are powers of two, so the 112 pixel GIFs are drawn at 128 and the
 * 200 pixel ones at 256.
 */
export function gameTextureSize(size: number): number {
	return size > 0 ? 2 ** Math.ceil(Math.log2(size)) : 0;
}

async function decodeFrame(
	decoder: ImageDecoder,
	frameIndex: number
): Promise<ImageBitmap> {
	const { image } = await decoder.decode({ frameIndex });
	try {
		return await createImageBitmap(image);
	} finally {
		image.close();
	}
}

async function decodeFrames(
	data: ArrayBuffer,
	type: string
): Promise<ImageBitmap[]> {
	const decoder = new ImageDecoder({ data, type });
	const frames: ImageBitmap[] = [];
	try {
		await decoder.tracks.ready;
		await decoder.completed;
		const count = decoder.tracks.selectedTrack?.frameCount ?? 1;
		for (let index = 0; index < Math.min(count, MOST_FRAMES); index += 1) {
			// biome-ignore lint/performance/noAwaitInLoops: a decoder gives its frames in order, one at a time
			frames.push(await decodeFrame(decoder, index));
		}
		return frames;
	} catch (error) {
		for (const frame of frames) {
			frame.close();
		}
		throw error;
	} finally {
		decoder.close();
	}
}

/**
 * The picture at `url` with its frames, or null when it stands still or this
 * browser cannot read the frames: the scene then shows the picture as it is.
 */
export async function loadMovingSprite(
	THREE: typeof Three,
	url: string
): Promise<MovingSprite | null> {
	if (typeof ImageDecoder === "undefined") {
		return null;
	}
	const answer = await fetch(url);
	const [mime = ""] = (answer.headers.get("content-type") ?? "").split(";");
	const type = mime.trim();
	if (
		!(
			answer.ok &&
			(type === "image/gif" || type === "image/webp") &&
			(await ImageDecoder.isTypeSupported(type))
		)
	) {
		return null;
	}
	const frames = await decodeFrames(await answer.arrayBuffer(), type);
	const canvas = document.createElement("canvas");
	const pen = canvas.getContext("2d");
	const [first] = frames;
	if (!(pen && first && frames.length > 1)) {
		for (const frame of frames) {
			frame.close();
		}
		return null;
	}
	canvas.width = first.width;
	canvas.height = first.height;
	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	let shown = -1;
	const show = (seconds: number) => {
		const index = movingFrameAt(seconds, frames.length);
		const frame = frames[index];
		if (index === shown || !frame) {
			return;
		}
		shown = index;
		pen.clearRect(0, 0, canvas.width, canvas.height);
		pen.drawImage(frame, 0, 0);
		texture.needsUpdate = true;
	};
	show(0);
	return {
		dispose() {
			texture.dispose();
			for (const frame of frames) {
				frame.close();
			}
			frames.length = 0;
		},
		show,
		texture,
	};
}

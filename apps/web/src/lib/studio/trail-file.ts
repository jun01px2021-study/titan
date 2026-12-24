// Makes the texture of a Trail item from the player's picture: the kept part
// laid along the trail, tinted, its sides softened (trail-texture.ts).
import type { Crop, Size } from "./crop";
import { drawFrame, pngOf, sheetOf } from "./encode";
import { type StudioSource, withSource } from "./source";
import {
	type PatternCount,
	type Rgb,
	softenSides,
	TRAIL_SIZE,
	tintPixels,
	trailTiles,
} from "./trail-texture";

export interface TrailLookOptions {
	copies: PatternCount;
	/** Joins the pattern without a seam. */
	smooth: boolean;
	/** 0 to 1: how much of the sides fades out. */
	soft: number;
	tint: Rgb;
	/** 0 (none) to 1. */
	tintStrength: number;
}

/** The size one copy of the picture has in the texture: the crop's frame. */
export const trailTileSize = (copies: PatternCount, smooth: boolean): Size => ({
	height: trailTiles(copies, smooth)[0]?.height ?? TRAIL_SIZE,
	width: TRAIL_SIZE,
});

/** The finished texture as a PNG. A moving picture gives its first frame. */
export async function makeTrail(options: {
	crop: Crop;
	look: TrailLookOptions;
	signal?: AbortSignal;
	source: StudioSource;
}): Promise<File> {
	const { crop, look, signal, source } = options;
	const size = trailTileSize(look.copies, look.smooth);
	const tile = sheetOf(size);
	const texture = sheetOf({ height: TRAIL_SIZE, width: TRAIL_SIZE });
	try {
		await withSource(source, async () => {
			const image = await source.frameAt(0, signal);
			drawFrame(tile.context, image, source, size, crop);
		});
		const { context } = texture;
		for (const { flipped, height, y } of trailTiles(look.copies, look.smooth)) {
			context.setTransform(
				1,
				0,
				0,
				flipped ? -1 : 1,
				0,
				flipped ? y + height : y
			);
			context.drawImage(tile.canvas, 0, 0);
		}
		context.resetTransform();
		const pixels = context.getImageData(0, 0, TRAIL_SIZE, TRAIL_SIZE);
		tintPixels(pixels.data, look.tint, look.tintStrength);
		softenSides(pixels.data, TRAIL_SIZE, look.soft);
		context.putImageData(pixels, 0, 0);
		return await pngOf(texture.canvas, source.name);
	} finally {
		tile.free();
		texture.free();
	}
}

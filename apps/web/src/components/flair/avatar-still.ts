// The titan 3D avatar (#434, #1335): the player's head and shoulders as they
// last wore a class in game (or the class as it comes), drawn once in the
// browser by the same stage as the "Worn in game" card. In the pose they wear
// (#1969) he is filmed: a still, and a sheet of every moment when he moves.
// The pictures are uploaded see-through, once, and the backdrop the player
// wears goes behind them (#1833), so no list ever draws 3D. There is no render
// worker on the server yet; the browser that wears the look draws it.

import { AVATAR_PICTURE_SIZE } from "@hype/contracts/avatar-choice";
import {
	type WardrobeLoadout,
	wornPoses,
} from "@hype/contracts/wardrobe-catalog";
import type { WornClassLook } from "@hype/contracts/worn-look";
import {
	type ClassCatalog,
	filmMerc,
	hasWebGL,
	type MercSpec,
} from "@hype/tf-stage";

import { portraitOf } from "@/components/tf2/loadouts/portraits";
import { cutBust } from "@/components/worn-look/bust-cut";
import { playMercEffect } from "@/components/worn-look/merc-effect";
import { wornSpec } from "@/components/worn-look/worn-spec";

/** The bust is under half of the figure, so it is drawn at twice the size. */
const STILL_SCALE = 2;
const STILL_QUALITY = 0.92;
/** A moment of the film shows for a twelfth of a second. */
const SHEET_QUALITY = 0.8;

export interface DrawnAvatar {
	/** The pose moves: its moments on one sheet. */
	motion: { frames: number; ms: number; sheet: Blob } | null;
	/** He stands in the worn pose; false when this class cannot do it. */
	posed: boolean;
	/** The see-through square. */
	still: Blob;
}

function loadImage(url: string): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const image = new Image();
		image.onload = () => resolve(image);
		image.onerror = () => reject(new Error("The still did not load."));
		image.src = url;
	});
}

const blobOf = (canvas: HTMLCanvasElement, quality: number) =>
	new Promise<Blob>((resolve, reject) => {
		canvas.toBlob(
			(blob) =>
				blob
					? resolve(blob)
					: reject(new Error("The picture could not be drawn.")),
			"image/webp",
			quality
		);
	});

/** In his usual pose: the bust, cut from a picture of all of him. */
async function drawBust(spec: MercSpec): Promise<Blob | null> {
	const full = await portraitOf(spec, "studio", STILL_SCALE);
	const bust = full ? await cutBust(full) : null;
	if (!bust) {
		return null;
	}
	try {
		const image = await loadImage(bust);
		const canvas = document.createElement("canvas");
		canvas.width = AVATAR_PICTURE_SIZE;
		canvas.height = AVATAR_PICTURE_SIZE;
		const context = canvas.getContext("2d");
		if (!context) {
			return null;
		}
		context.imageSmoothingQuality = "high";
		context.drawImage(image, 0, 0, canvas.width, canvas.height);
		return await blobOf(canvas, STILL_QUALITY);
	} finally {
		URL.revokeObjectURL(bust);
	}
}

/**
 * The pictures of a look in the pose of `worn`, or in the usual pose without
 * one. A worn Unusual is not in them: it is drawn over the avatar wherever it
 * shows (PlayerAvatar, #1897). Null where 3D cannot be drawn.
 */
export async function drawAvatar(
	catalog: ClassCatalog,
	look: WornClassLook,
	worn: WardrobeLoadout
): Promise<DrawnAvatar | null> {
	if (!hasWebGL()) {
		return null;
	}
	const spec = wornSpec(catalog, look, wornPoses(worn));
	const film = spec.act
		? await filmMerc(spec, { light: "studio", playEffect: playMercEffect })
		: null;
	if (!film) {
		const still = await drawBust(wornSpec(catalog, look));
		return still && { motion: null, posed: false, still };
	}
	const { motion, still } = film;
	return {
		motion: motion && {
			frames: motion.frames,
			ms: motion.ms,
			sheet: await blobOf(motion.canvas, SHEET_QUALITY),
		},
		posed: true,
		still: await blobOf(still, STILL_QUALITY),
	};
}

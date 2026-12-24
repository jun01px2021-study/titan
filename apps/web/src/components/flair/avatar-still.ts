// The titan 3D avatar (#434, #1335): the player's head and shoulders as they
// last wore a class in game (or the class as it comes), drawn once in the
// browser by the same stage as the "Worn in game" card and cut to a square.
// It is uploaded see-through, once, and the backdrop the player wears goes
// behind it (#1833), so no list ever draws 3D. There is no render worker on
// the server yet; the browser that chooses the picture is the one that draws
// it.

import { AVATAR_PICTURE_SIZE } from "@hype/contracts/avatar-choice";
import type { MercSpec } from "@hype/tf-stage";

import { portraitOf } from "@/components/tf2/loadouts/portraits";
import { cutBust } from "@/components/worn-look/bust-cut";

/** The bust is under half of the figure, so it is drawn at twice the size. */
const STILL_SCALE = 2;

function loadImage(url: string): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const image = new Image();
		image.onload = () => resolve(image);
		image.onerror = () => reject(new Error("The still did not load."));
		image.src = url;
	});
}

/**
 * The see-through head and shoulders, as an address an img can show (the
 * caller revokes it). Null where 3D cannot be drawn.
 */
export async function drawBust(spec: MercSpec): Promise<string | null> {
	const full = await portraitOf(spec, "studio", STILL_SCALE);
	return full ? await cutBust(full) : null;
}

/**
 * The picture to upload: the bust as a see-through square. The server puts
 * the backdrop behind it (apps/server/src/services/core/avatar-look.ts).
 */
export async function avatarSquare(bust: string): Promise<Blob | null> {
	const image = await loadImage(bust);
	const side = AVATAR_PICTURE_SIZE;
	const canvas = document.createElement("canvas");
	canvas.width = side;
	canvas.height = side;
	const context = canvas.getContext("2d");
	if (!context) {
		return null;
	}
	context.imageSmoothingQuality = "high";
	context.drawImage(image, 0, 0, side, side);
	return await new Promise<Blob | null>((resolve) => {
		canvas.toBlob(resolve, "image/webp", 0.92);
	});
}

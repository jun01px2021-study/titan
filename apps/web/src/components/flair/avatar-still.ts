// The titan 3D avatar (#434, #1335): the player's head and shoulders as they
// last wore a class in game (or the class as it comes), drawn once in the
// browser by the same stage as the "Worn in game" card and cut to a square.
// The see-through cut stands on any backdrop in the preview; saving lays it on
// the picked one. The result is a plain picture, uploaded once and served like
// any other avatar, so no list ever draws 3D. There is no render worker on the
// server yet; the browser that chooses the picture is the one that draws it.

import { AVATAR_PICTURE_SIZE } from "@hype/contracts/avatar-choice";
import type { MercSpec } from "@hype/tf-stage";

import { portraitOf } from "@/components/tf2/loadouts/portraits";
import { cutBust } from "@/components/worn-look/bust-cut";
import { BACKDROP_MID, type BackdropTones } from "./avatar-backdrops";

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

/** CSS colours (`var()`, `color-mix()`) as plain ones a canvas takes. */
function plainTones(tones: BackdropTones): BackdropTones {
	const probe = document.createElement("span");
	probe.hidden = true;
	document.body.append(probe);
	const plain = (colour: string) => {
		probe.style.color = colour;
		return getComputedStyle(probe).color;
	};
	const answer = {
		edge: plain(tones.edge),
		mid: plain(tones.mid),
		spot: plain(tones.spot),
	};
	probe.remove();
	return answer;
}

/** The finished picture: the backdrop and the bust over it, a WebP square. */
export async function composeAvatar(
	bust: string,
	backdrop: BackdropTones
): Promise<Blob | null> {
	const image = await loadImage(bust);
	const side = AVATAR_PICTURE_SIZE;
	const canvas = document.createElement("canvas");
	canvas.width = side;
	canvas.height = side;
	const context = canvas.getContext("2d");
	if (!context) {
		return null;
	}
	const { edge, mid, spot } = plainTones(backdrop);
	const cx = side / 2;
	const cy = side * 0.38;
	// `circle at 50% 38%` reaches the farthest corner.
	const reach = Math.hypot(cx, side - cy);
	const wall = context.createRadialGradient(cx, cy, 0, cx, cy, reach);
	wall.addColorStop(0, spot);
	wall.addColorStop(BACKDROP_MID, mid);
	wall.addColorStop(1, edge);
	context.fillStyle = wall;
	context.fillRect(0, 0, side, side);
	context.imageSmoothingQuality = "high";
	context.drawImage(image, 0, 0, side, side);
	return await new Promise<Blob | null>((resolve) => {
		canvas.toBlob(resolve, "image/webp", 0.92);
	});
}

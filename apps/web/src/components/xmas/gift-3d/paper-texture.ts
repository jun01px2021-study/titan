// The present's paper as a WebGL texture: one tile of the print painted on a
// 2D canvas and repeated over the box. The advent prints reuse the SVG
// paths of ../advent/present-wraps.tsx (one tile is 24 units square), so the
// 3D present wears the same paper as the drawn one.

import type { StageKit } from "@hype/tf-stage";
import type * as Three from "three";

import { STRIPES } from "../advent/present-wraps";
import type { GiftWrap } from "./wraps";

/** Tile units (the SVG pattern's) and the canvas pixels of one tile. */
const TILE = 24;
const PX = 192;

/** The candy's thin second stripe, 4 units after each red one. */
const CANDY_ACCENT = "M-16 26 L12 -2 M-4 26 L24 -2 M8 26 L36 -2 M20 26 L48 -2";
/** Kraft fibres: 12 units apart, so they carry on across the tile's edges. */
const FIBRES =
	"M-2 2 L2 -2 M-2 14 L14 -2 M-2 26 L26 -2 M10 26 L26 10 M22 26 L26 22";

/** Paints the print of `wrap` over one TILE square (already filled with paper). */
function paintPrint(ctx: CanvasRenderingContext2D, wrap: GiftWrap) {
	const { ink, accent = ink } = wrap;
	const dot = (x: number, y: number, r: number, fill: string, alpha = 1) => {
		ctx.globalAlpha = alpha;
		ctx.fillStyle = fill;
		ctx.beginPath();
		ctx.arc(x, y, r, 0, Math.PI * 2);
		ctx.fill();
		ctx.globalAlpha = 1;
	};
	const stroke = (d: string, width: number, colour = ink) => {
		ctx.strokeStyle = colour;
		ctx.lineWidth = width;
		ctx.lineCap = "round";
		ctx.stroke(new Path2D(d));
	};
	switch (wrap.print) {
		case "dots":
			dot(6, 6, 3.2, ink);
			dot(18, 18, 3.2, ink);
			dot(18, 5, 1.6, ink, 0.55);
			return;
		case "stripes":
			stroke(STRIPES, 5);
			return;
		case "stars":
			stroke(
				"M6 2 V10 M2 6 H10 M3.2 3.2 L8.8 8.8 M8.8 3.2 L3.2 8.8 M18 14 V22 M14 18 H22 M15.2 15.2 L20.8 20.8 M20.8 15.2 L15.2 20.8",
				1.3
			);
			return;
		case "checks":
			ctx.globalAlpha = 0.55;
			ctx.fillStyle = ink;
			ctx.fillRect(8, 0, 8, 24);
			ctx.fillRect(0, 8, 24, 8);
			ctx.globalAlpha = 1;
			return;
		case "holly":
			ctx.fillStyle = "#2a7d55";
			ctx.fill(new Path2D("M3 9 C5 5 9 5 10 8 C7 8 5 10 3 9 Z"));
			ctx.fill(new Path2D("M15 21 C17 17 21 17 22 20 C19 20 17 22 15 21 Z"));
			dot(10.5, 9.5, 1.8, ink);
			dot(13.8, 20.6, 1.8, ink);
			return;
		case "zigzag":
			stroke(
				"M0 8 L6 3 L12 8 L18 3 L24 8 M0 20 L6 15 L12 20 L18 15 L24 20",
				2.4
			);
			return;
		case "twine":
			stroke("M3 5 l4 1 M15 13 l4 -1 M8 20 l3 -1 M18 4 l2 2 M5 14 l2 -1", 1.4);
			return;
		case "candy":
			stroke(STRIPES, 4.2);
			stroke(CANDY_ACCENT, 1, accent);
			return;
		case "kraft":
			stroke(FIBRES, 0.5);
			return;
		case "sprinkle":
			dot(4, 4, 1.6, ink);
			dot(16, 10, 1, accent);
			dot(10, 18, 1.6, ink);
			dot(21, 21, 1, accent);
			return;
		case "tartan":
			ctx.globalAlpha = 0.6;
			ctx.fillStyle = ink;
			ctx.fillRect(8, 0, 8, 24);
			ctx.fillRect(0, 8, 24, 8);
			ctx.globalAlpha = 1;
			stroke("M12 0 V24 M0 12 H24", 0.6, accent);
			return;
		default:
			return;
	}
}

/** The paper of `wrap`, repeated `repeat` times across a box face. */
export function paperTexture(
	kit: StageKit,
	wrap: GiftWrap,
	repeat: number
): Three.CanvasTexture {
	const { THREE } = kit;
	const canvas = document.createElement("canvas");
	canvas.width = PX;
	canvas.height = PX;
	const ctx = canvas.getContext("2d");
	if (ctx) {
		ctx.scale(PX / TILE, PX / TILE);
		ctx.fillStyle = wrap.paper;
		ctx.fillRect(0, 0, TILE, TILE);
		paintPrint(ctx, wrap);
	}
	const texture = new THREE.CanvasTexture(canvas);
	texture.colorSpace = THREE.SRGBColorSpace;
	texture.wrapS = THREE.RepeatWrapping;
	texture.wrapT = THREE.RepeatWrapping;
	texture.repeat.set(repeat, repeat);
	texture.anisotropy = 4;
	return texture;
}

/** A soft round shadow for under the present (no shadow maps: cheap). */
export function shadowTexture(kit: StageKit): Three.CanvasTexture {
	const canvas = document.createElement("canvas");
	canvas.width = 128;
	canvas.height = 128;
	const ctx = canvas.getContext("2d");
	if (ctx) {
		const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
		gradient.addColorStop(0, "rgba(0,0,0,0.5)");
		gradient.addColorStop(0.55, "rgba(0,0,0,0.22)");
		gradient.addColorStop(1, "rgba(0,0,0,0)");
		ctx.fillStyle = gradient;
		ctx.fillRect(0, 0, 128, 128);
	}
	return new kit.THREE.CanvasTexture(canvas);
}

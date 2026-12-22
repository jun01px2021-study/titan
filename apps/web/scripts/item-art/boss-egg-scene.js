// The Horsemann Egg (titan#1049) and the seven Legend Eggs (titan#1075), in
// the look of the shop's older boss eggs (Merasmus, Monoculus, Skeleton
// Horde): a pale egg with big round spots in one tint, and what is inside it
// standing at the lower right.
//
//   horsemann  the Horseless Headless Horsemann on a pumpkin orange egg
//   legends    the mercenary each Legend is, on an egg in its team's colour:
//              I Medic, II Heavy, III Soldier, IV Pyro, V Sniper,
//              VI Engineer, VII Spy
//
// The figures are TF2 Wiki renders (merc-render.js).
import { Group, LatheGeometry, Mesh, MeshBasicMaterial, Vector2 } from "three";
import { canvas2d, colorTexture } from "./item-art-stage.js";
import { blu, bluSuit, daylight, place, wikiRender } from "./merc-render.js";

/** Egg half height and widest radius, measured on the older eggs. */
const EGG = { h: 1, r: 0.833 };
/** Tints as [r, g, b]: the shade the shell falls off to, and its spots. */
const ORANGE = [186, 104, 46];
const RED = [152, 84, 86];
const BLU = [84, 118, 156];
/**
 * The spots as shares of the egg's box: centre, radii, turn, and how far
 * each is darkened, copied from the older eggs.
 */
const SPOTS = [
	{ dark: 1, rx: 0.243, ry: 0.186, turn: 0.2, x: 0.61, y: 0.293 },
	{ dark: 0.68, rx: 0.13, ry: 0.153, turn: 0, x: 0.17, y: 0.59 },
	{ dark: 0.72, rx: 0.17, ry: 0.225, turn: 0.75, x: 0.8, y: 0.79 },
];

const rgba = (c, k, alpha = 1) =>
	`rgba(${c.map((v) => Math.min(255, Math.round(v * k))).join()}, ${alpha})`;

/** Lays a gradient of `tint` over the whole canvas: [stop, alpha] pairs. */
function wash(c, s, gradient, tint, stops) {
	for (const [at, alpha] of stops) {
		gradient.addColorStop(at, rgba(tint, 1.12, alpha));
	}
	c.fillStyle = gradient;
	c.fillRect(0, 0, s, s);
}

/**
 * The painted shell seen from the front, shading included as on the older
 * eggs: white at the upper right, the tint round the edge and lower left.
 */
function shellTexture(tint) {
	const s = 1024;
	const [canvas, c] = canvas2d(s, s);
	c.fillStyle = "#ffffff";
	c.fillRect(0, 0, s, s);
	wash(
		c,
		s,
		c.createLinearGradient(s * 0.68, s * 0.22, s * 0.2, s * 1.02),
		tint,
		[
			[0, 0],
			[0.3, 0.06],
			[1, 0.72],
		]
	);
	wash(
		c,
		s,
		c.createRadialGradient(
			s * 0.54,
			s * 0.48,
			s * 0.24,
			s * 0.5,
			s * 0.5,
			s * 0.51
		),
		tint,
		[
			[0, 0],
			[0.55, 0.1],
			[1, 0.62],
		]
	);
	for (const { dark, rx, ry, turn, x, y } of SPOTS) {
		const paint = c.createLinearGradient(0, (y - ry) * s, 0, (y + ry) * s);
		paint.addColorStop(0, rgba(tint, dark * 1.14));
		paint.addColorStop(1, rgba(tint, dark * 0.9));
		c.fillStyle = paint;
		c.beginPath();
		c.ellipse(x * s, y * s, rx * s, ry * s, turn, 0, Math.PI * 2);
		c.fill();
	}
	return colorTexture(canvas);
}

/** The egg, with the paint projected on from the front. */
function buildEgg(tint) {
	const pts = [];
	for (let j = 0; j <= 96; j += 1) {
		const t = (j / 96) * Math.PI;
		const r = EGG.r * Math.sin(t) * (1 + 0.14 * Math.cos(t));
		pts.push(new Vector2(Math.max(r, 1e-4), -Math.cos(t) * EGG.h));
	}
	const geo = new LatheGeometry(pts, 96);
	const pos = geo.getAttribute("position");
	const uv = geo.getAttribute("uv");
	for (let i = 0; i < uv.count; i += 1) {
		uv.setXY(
			i,
			pos.getX(i) / (2 * EGG.r) + 0.5,
			pos.getY(i) / (2 * EGG.h) + 0.5
		);
	}
	const egg = new Group();
	egg.add(
		new Mesh(
			geo,
			new MeshBasicMaterial({ map: shellTexture(tint), toneMapped: false })
		)
	);
	return egg;
}

/** An egg in `tint` with a wiki render (through `repaint`) of what hatches. */
function bossEgg(file, tint, repaint = (render) => render) {
	let figure = null;
	return {
		build: () => buildEgg(tint),
		fit: 0.9,
		async load() {
			figure = repaint(await wikiRender(file));
		},
		overlay(ctx, size) {
			place(
				ctx,
				size,
				figure,
				{ h: 0.56, w: 0.44, x: 0.54, y: 0.41 },
				{ side: 0.6 }
			);
		},
		pose: { x: 0, y: 0, z: 0 },
		real: true,
		shift: [-0.03, -0.01],
	};
}

export const horsemannEgg = bossEgg("c/cd/HHH.png", ORANGE, daylight);
export const legendEgg1 = bossEgg("2/26/Medic.png", RED);
export const legendEgg2 = bossEgg("0/08/Heavy.png", BLU, blu);
export const legendEgg3 = bossEgg("7/7b/Soldier.png", RED);
export const legendEgg4 = bossEgg("c/c8/Pyro.png", RED);
export const legendEgg5 = bossEgg("8/8f/Sniper.png", BLU, blu);
export const legendEgg6 = bossEgg("d/d8/Engineer.png", RED);
export const legendEgg7 = bossEgg("3/36/Spy.png", BLU, bluSuit);

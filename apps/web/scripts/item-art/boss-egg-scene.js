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
import {
	Group,
	LatheGeometry,
	Mesh,
	MeshPhysicalMaterial,
	Vector2,
} from "three";
import { canvas2d, colorTexture } from "./item-art-stage.js";
import { blu, place, wikiRender } from "./merc-render.js";

/** Egg half height and widest radius, measured on the older eggs. */
const EGG = { h: 1, r: 0.833 };
/** Tints as [r, g, b]: the spots, and the shade the shell falls off to. */
const ORANGE = [176, 98, 44];
const RED = [158, 74, 72];
const BLU = [84, 116, 152];
/**
 * The spots as shares of the egg's box: centre, radii, turn, and how far
 * each is darkened, copied from the older eggs.
 */
const SPOTS = [
	{ dark: 1, rx: 0.243, ry: 0.186, turn: 0.2, x: 0.61, y: 0.293 },
	{ dark: 0.66, rx: 0.13, ry: 0.153, turn: 0, x: 0.18, y: 0.59 },
	{ dark: 0.72, rx: 0.17, ry: 0.225, turn: 0.75, x: 0.8, y: 0.79 },
];

const rgb = (c, k = 1) => `rgb(${c.map((v) => Math.round(v * k)).join()})`;

/** The painted shell seen from the front. */
function shellTexture(tint) {
	const s = 1024;
	const [canvas, c] = canvas2d(s, s);
	const shade = c.createRadialGradient(
		s * 0.62,
		s * 0.3,
		s * 0.2,
		s * 0.62,
		s * 0.3,
		s * 0.86
	);
	const pale = tint.map((v) => v + (255 - v) * 0.42);
	shade.addColorStop(0, "#fbfaf8");
	shade.addColorStop(0.3, rgb(tint.map((v) => v + (250 - v) * 0.88)));
	shade.addColorStop(1, rgb(pale));
	c.fillStyle = shade;
	c.fillRect(0, 0, s, s);
	for (const spot of SPOTS) {
		c.fillStyle = rgb(tint, spot.dark);
		c.beginPath();
		c.ellipse(
			spot.x * s,
			spot.y * s,
			spot.rx * s,
			spot.ry * s,
			spot.turn,
			0,
			Math.PI * 2
		);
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
			new MeshPhysicalMaterial({ map: shellTexture(tint), roughness: 0.8 })
		)
	);
	return egg;
}

/** An egg in `tint` with a wiki render of what hatches from it. */
function bossEgg(file, tint) {
	let figure = null;
	return {
		build: () => buildEgg(tint),
		fit: 0.9,
		async load() {
			const render = await wikiRender(file);
			figure = tint === BLU ? blu(render) : render;
		},
		overlay(ctx, size) {
			place(
				ctx,
				size,
				figure,
				{ h: 0.56, w: 0.5, x: 0.48, y: 0.42 },
				{ side: 1 }
			);
		},
		pose: { x: 0, y: 0, z: 0 },
		shift: [-0.05, -0.01],
	};
}

export const horsemannEgg = bossEgg("c/cd/HHH.png", ORANGE);
export const legendEgg1 = bossEgg("2/26/Medic.png", RED);
export const legendEgg2 = bossEgg("0/08/Heavy.png", BLU);
export const legendEgg3 = bossEgg("7/7b/Soldier.png", RED);
export const legendEgg4 = bossEgg("c/c8/Pyro.png", RED);
export const legendEgg5 = bossEgg("8/8f/Sniper.png", BLU);
export const legendEgg6 = bossEgg("d/d8/Engineer.png", RED);
export const legendEgg7 = bossEgg("3/36/Spy.png", BLU);

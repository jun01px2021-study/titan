// A pet egg (#1608, #2001): a matte egg with a paw print, lying in a nest of
// straw. The nest and the paw keep it apart from the spotted boss eggs and the
// glowing Legend Eggs. Shared by the 3D view (./egg-scene.ts) and the item
// pictures (scripts/item-art/pet-egg-scene.js), so it takes three.js from its
// caller and loads nothing.
import type * as Three from "three";

import type { EggLook, EggPattern } from "./egg-looks";

/** Egg half height and widest radius. */
const EGG = { h: 1, r: 0.8 };
const STRAW = ["#d9b05a", "#c79842", "#e6c476", "#a87a34", "#b98c3e"];
const STALKS = 420;
const TEXTURE = 1024;

type Spot = readonly [
	x: number,
	y: number,
	rx: number,
	ry: number,
	turn: number,
];

/**
 * The paw as shares of the egg's box, y down: the pad's three lobes, then the
 * four toes.
 */
const PAW: readonly Spot[] = [
	[0.5, 0.53, 0.115, 0.1, 0],
	[0.415, 0.59, 0.085, 0.07, -0.5],
	[0.585, 0.59, 0.085, 0.07, 0.5],
	[0.295, 0.455, 0.056, 0.078, -0.45],
	[0.422, 0.345, 0.06, 0.088, -0.12],
	[0.578, 0.345, 0.06, 0.088, 0.12],
	[0.705, 0.455, 0.056, 0.078, 0.45],
];

/** The same numbers every time, so every egg of a kind looks the same. */
function noise(seed: number): () => number {
	const M = 4_294_967_296;
	let s = seed % M;
	return () => {
		s = (s * 1_664_525 + 1_013_904_223) % M;
		return s / M;
	};
}

type Ink = CanvasRenderingContext2D;

function ellipse(c: Ink, [x, y, rx, ry, turn]: Spot, grow = 0) {
	const s = TEXTURE;
	c.beginPath();
	c.ellipse(
		x * s,
		y * s,
		(rx + grow) * s,
		(ry + grow) * s,
		turn,
		0,
		Math.PI * 2
	);
	c.fill();
}

function star(c: Ink, x: number, y: number, size: number, turn: number) {
	c.beginPath();
	for (let i = 0; i < 10; i += 1) {
		const r = (i % 2 === 0 ? size : size * 0.45) * TEXTURE;
		const a = turn + (i * Math.PI) / 5;
		c.lineTo(x * TEXTURE + Math.sin(a) * r, y * TEXTURE - Math.cos(a) * r);
	}
	c.closePath();
	c.fill();
}

/** A line across the shell at height `y`; `step` makes it a zigzag. */
function line(c: Ink, y: number, width: number, step = 0) {
	c.lineWidth = width * TEXTURE;
	c.lineJoin = "round";
	c.beginPath();
	for (let i = 0; i <= 16; i += 1) {
		const up = i % 2 === 0 ? step : -step;
		c.lineTo((i / 16) * TEXTURE, (y + up) * TEXTURE);
	}
	c.stroke();
}

/** Places round the paw, clear of it: rows above and below. */
const AROUND: readonly (readonly [x: number, y: number])[] = [
	[0.5, 0.13],
	[0.34, 0.19],
	[0.66, 0.19],
	[0.2, 0.32],
	[0.8, 0.32],
	[0.13, 0.55],
	[0.87, 0.55],
	[0.24, 0.7],
	[0.76, 0.7],
	[0.41, 0.77],
	[0.59, 0.77],
];

const PATTERNS: Readonly<Record<EggPattern, (c: Ink) => void>> = {
	bands(c) {
		line(c, 0.16, 0.035);
		line(c, 0.215, 0.012);
		line(c, 0.735, 0.012);
		line(c, 0.79, 0.035);
	},
	dots(c) {
		for (const [x, y] of AROUND) {
			ellipse(c, [x, y, 0.034, 0.038, 0]);
		}
	},
	none: () => undefined,
	stars(c) {
		for (const [at, [x, y]] of AROUND.entries()) {
			star(c, x, y, at % 2 === 0 ? 0.046 : 0.032, at * 0.7);
		}
	},
	zigzag(c) {
		line(c, 0.18, 0.026, 0.026);
		line(c, 0.76, 0.026, 0.026);
	},
};

/** The shell seen from the front: speckles, the pattern and the paw. */
function shellTexture(three: typeof Three, look: EggLook) {
	const canvas = document.createElement("canvas");
	canvas.width = TEXTURE;
	canvas.height = TEXTURE;
	const c = canvas.getContext("2d");
	if (c) {
		c.fillStyle = look.shell;
		c.fillRect(0, 0, TEXTURE, TEXTURE);
		const rnd = noise(1608);
		for (let i = 0; i < 150; i += 1) {
			const r = 0.003 + rnd() ** 3 * 0.011;
			c.fillStyle = `rgba(${look.speckle}, ${0.25 + rnd() * 0.4})`;
			ellipse(c, [rnd(), rnd(), r, r * (0.7 + rnd() * 0.5), rnd() * 3]);
		}
		c.fillStyle = look.patternColour;
		c.strokeStyle = look.patternColour;
		PATTERNS[look.pattern](c);
		// A clear ring of shell round the paw, so nothing touches it.
		c.fillStyle = look.shell;
		for (const part of PAW) {
			ellipse(c, part, 0.022);
		}
		c.fillStyle = look.paw;
		for (const part of PAW) {
			ellipse(c, part);
		}
	}
	const texture = new three.CanvasTexture(canvas);
	texture.colorSpace = three.SRGBColorSpace;
	texture.anisotropy = 8;
	return texture;
}

/** The egg, with the paint projected on from the front. */
function buildEgg(three: typeof Three, look: EggLook) {
	const points: Three.Vector2[] = [];
	for (let j = 0; j <= 96; j += 1) {
		const t = (j / 96) * Math.PI;
		const r = EGG.r * Math.sin(t) * (1 + 0.14 * Math.cos(t));
		points.push(new three.Vector2(Math.max(r, 1e-4), -Math.cos(t) * EGG.h));
	}
	const shape = new three.LatheGeometry(points, 96);
	const at = shape.getAttribute("position");
	const uv = shape.getAttribute("uv");
	for (let i = 0; i < uv.count; i += 1) {
		uv.setXY(i, at.getX(i) / (2 * EGG.r) + 0.5, at.getY(i) / (2 * EGG.h) + 0.5);
	}
	const egg = new three.Mesh(
		shape,
		new three.MeshStandardMaterial({
			map: shellTexture(three, look),
			metalness: look.metalness,
			roughness: 0.75,
		})
	);
	egg.rotation.set(0.06, 0, -0.1);
	return egg;
}

/** One bent stalk along the ring. */
function stalk(
	three: typeof Three,
	rnd: () => number,
	paints: readonly Three.Material[]
) {
	const angle = rnd() * Math.PI * 2;
	const length = 0.35 + rnd() * 0.5;
	const lift = rnd();
	const radius = 0.72 + rnd() * 0.24;
	const y = -0.94 + lift * 0.4;
	const lean = (rnd() - 0.5) * (0.12 + lift * 0.2);
	const points = [-1, 0, 1].map((k) => {
		const a = angle + (k * length) / 2 / radius;
		// Ends stick out a little from the ring.
		const r = radius + Math.abs(k) * (rnd() * 0.14 - 0.02);
		return new three.Vector3(Math.sin(a) * r, y + k * lean, Math.cos(a) * r);
	});
	return new three.Mesh(
		new three.TubeGeometry(
			new three.CatmullRomCurve3(points),
			8,
			0.017 + rnd() * 0.013,
			6
		),
		paints[Math.floor(rnd() * paints.length)]
	);
}

/** The egg in its nest, about two units high round the origin. */
export function buildPetEgg(three: typeof Three, look: EggLook): Three.Group {
	const rnd = noise(77);
	const paints = STRAW.map(
		(color) => new three.MeshStandardMaterial({ color, roughness: 0.9 })
	);
	const item = new three.Group();
	item.add(buildEgg(three, look));
	for (let i = 0; i < STALKS; i += 1) {
		item.add(stalk(three, rnd, paints));
	}
	return item;
}

// The shapes the guild trophies are put together from (titan#1689): blocks
// with a bevelled edge, turned and bent metal, struck numerals and laurel.
// three.js: loaded with trophy-models.ts, never with a page.
import {
	type BufferGeometry,
	CatmullRomCurve3,
	Color,
	ExtrudeGeometry,
	Group,
	LatheGeometry,
	type Material,
	Mesh,
	MeshPhysicalMaterial,
	Shape,
	SphereGeometry,
	SRGBColorSpace,
	TubeGeometry,
	Vector2,
	Vector3,
} from "three";
import {
	mergeGeometries,
	toCreasedNormals,
} from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { cssColorRgb } from "./badge-paint";
import { KIT_FINISH, KIT_METALS } from "./medal-kit-shapes";

/** A trophy's own metals: the medals', and bronze for third place. */
export type TrophyMetal = "bronze" | "gold" | "platinum" | "silver";

const BRONZE: [string, string, string] = ["#f0c39a", "#c07a45", "#7a4320"];

const metals = {
	bronze: { colors: BRONZE, rough: 0.3 },
	gold: { colors: KIT_METALS.gold, rough: KIT_FINISH.gold.rough },
	platinum: { colors: KIT_METALS.platinum, rough: KIT_FINISH.platinum.rough },
	silver: { colors: KIT_METALS.silver, rough: KIT_FINISH.silver.rough },
};

const color = (css: string) => {
	const [r, g, b] = cssColorRgb(css) ?? [1, 1, 1];
	return new Color().setRGB(r, g, b, SRGBColorSpace);
};

/** Struck metal, glazed as the medals' faces are. */
export function metal(kind: TrophyMetal, tone: 0 | 1 | 2 = 1) {
	const { colors, rough } = metals[kind];
	return new MeshPhysicalMaterial({
		clearcoat: 0.25,
		clearcoatRoughness: 0.14,
		color: color(colors[tone]),
		metalness: 1,
		roughness: tone === 2 ? rough + 0.16 : rough,
	});
}

/** Glossy enamel; named "season" it takes the guild's colour. */
export function enamel(css: string, name = "") {
	const material = new MeshPhysicalMaterial({
		clearcoat: 1,
		clearcoatRoughness: 0.1,
		color: color(css),
		metalness: 0,
		roughness: 0.3,
	});
	material.name = name;
	return material;
}

/** A cut stone in the guild's colour. */
export function gem(css: string) {
	const material = new MeshPhysicalMaterial({
		clearcoat: 1,
		clearcoatRoughness: 0.03,
		color: color(css),
		flatShading: true,
		metalness: 0.35,
		roughness: 0.08,
	});
	material.name = "season";
	return material;
}

/** Pieces of one material, joined into one mesh when the trophy is done. */
export class Pieces {
	private readonly parts = new Map<Material, BufferGeometry[]>();

	add(material: Material, ...pieces: BufferGeometry[]) {
		const list = this.parts.get(material) ?? [];
		for (const piece of pieces) {
			const flat = piece.index ? piece.toNonIndexed() : piece;
			flat.deleteAttribute("uv");
			list.push(flat);
		}
		this.parts.set(material, list);
	}

	build(): Group {
		const group = new Group();
		for (const [material, list] of this.parts) {
			group.add(new Mesh(mergeGeometries(list), material));
		}
		return group;
	}
}

/** Edges sharper than this stay sharp (radians). */
const CREASE = 0.6;

/** Front and back dead flat: the rounded edge must not bend their light. */
function flatFaces(geometry: BufferGeometry) {
	const at = geometry.getAttribute("position");
	const normal = geometry.getAttribute("normal");
	for (let i = 0; i < at.count; i += 3) {
		const z = at.getZ(i);
		// Only a face's triangles have all three corners at one depth.
		if (at.getZ(i + 1) === z && at.getZ(i + 2) === z) {
			for (const corner of [i, i + 1, i + 2]) {
				normal.setXYZ(corner, 0, 0, Math.sign(z));
			}
		}
	}
	return geometry;
}

/** `shape` as a slab `depth` thick with a rounded edge, centred on z 0. */
export function slab(shape: Shape, depth: number, bevel: number) {
	const geometry = new ExtrudeGeometry(shape, {
		bevelEnabled: true,
		bevelOffset: -bevel,
		bevelSegments: 4,
		bevelSize: bevel,
		bevelThickness: bevel,
		curveSegments: 20,
		depth: Math.max(0.001, depth - bevel * 2),
	});
	geometry.translate(0, 0, -depth / 2 + bevel);
	return flatFaces(toCreasedNormals(geometry, CREASE));
}

export function roundRect(w: number, h: number, r: number): Shape {
	const [x, y] = [w / 2, h / 2];
	const shape = new Shape();
	shape.moveTo(-x + r, -y);
	shape.lineTo(x - r, -y);
	shape.quadraticCurveTo(x, -y, x, -y + r);
	shape.lineTo(x, y - r);
	shape.quadraticCurveTo(x, y, x - r, y);
	shape.lineTo(-x + r, y);
	shape.quadraticCurveTo(-x, y, -x, y - r);
	shape.lineTo(-x, -y + r);
	shape.quadraticCurveTo(-x, -y, -x + r, -y);
	return shape;
}

/** A block standing on y = `y`: `w` wide, `h` high, `d` deep. */
export function block(
	w: number,
	h: number,
	d: number,
	y: number,
	bevel = 0.035
) {
	const geometry = slab(roundRect(w, d, 0.07), h, bevel);
	geometry.rotateX(-Math.PI / 2);
	return geometry.translate(0, y + h / 2, 0);
}

/** A turned piece from its outline, [radius, height] from the bottom up. */
export function turned(outline: [number, number][]) {
	const curve = new CatmullRomCurve3(
		outline.map(([r, y]) => new Vector3(r, y, 0))
	);
	const points = curve
		.getPoints(outline.length * 8)
		.map((p) => new Vector2(Math.max(0, p.x), p.y));
	return new LatheGeometry(points, 64);
}

/** Round bar bent through `points`. */
export const bent = (points: [number, number, number][], radius: number) =>
	new TubeGeometry(
		new CatmullRomCurve3(points.map((p) => new Vector3(...p))),
		40,
		radius,
		12
	);

/** A star's outline, `r` to its points. */
export function star(r: number, inner = 0.46): Shape {
	const shape = new Shape();
	for (let i = 0; i < 10; i += 1) {
		const a = Math.PI / 2 + (i * Math.PI) / 5;
		const at = i % 2 === 0 ? r : r * inner;
		const [x, y] = [at * Math.cos(a), at * Math.sin(a)];
		if (i === 0) {
			shape.moveTo(x, y);
		} else {
			shape.lineTo(x, y);
		}
	}
	shape.closePath();
	return shape;
}

export function circle(r: number): Shape {
	const shape = new Shape();
	shape.absarc(0, 0, r, 0, Math.PI * 2);
	return shape;
}

/** Mona Sans 1, 2 and 3 (weight 800, width 112), 721 units high. */
const NUMERALS = {
	1: "M200 0V458H14V593H46Q116 593 160 629Q204 664 210 721H382V0Z",
	2: "M22 0V32Q22 92 42 138Q62 184 96 220Q129 256 169 285Q210 315 250 340Q290 365 323 390Q357 414 377 441Q397 468 397 500Q397 528 385 546Q372 564 351 573Q331 583 307 583Q273 583 250 570Q226 557 214 535Q202 512 200 482L22 482Q29 563 65 618Q102 672 165 701Q228 729 315 729Q398 729 457 701Q516 673 548 623Q580 572 580 506Q580 461 564 425Q549 389 523 359Q497 329 465 305Q433 280 400 259Q366 238 335 220Q304 201 280 184Q257 166 245 147H581V0Z",
	3: "M313 -10Q219 -10 154 19Q89 47 55 100Q21 152 18 223H197Q198 194 213 173Q228 153 254 143Q280 132 314 132Q371 132 401 157Q431 182 431 223Q431 250 419 268Q406 286 382 296Q358 305 322 305H231V429H316Q351 429 373 439Q396 450 408 468Q420 486 420 510Q420 536 407 553Q395 570 372 579Q349 588 316 588Q284 588 260 578Q235 568 221 549Q207 529 204 500H28Q31 574 68 625Q105 676 170 703Q235 730 323 730Q408 730 471 707Q533 683 567 639Q601 595 601 532Q601 495 586 464Q572 433 545 410Q518 388 481 377V371Q522 363 552 340Q582 318 599 284Q615 250 615 207Q615 140 579 91Q542 43 474 17Q407 -10 313 -10Z",
};
const GLYPH_STEP = /([MHVLQZ])([^MHVLQZ]*)/g;

/** A numeral `h` high, its foot on y 0, centred on x 0. */
export function numeral(n: 1 | 2 | 3, h: number): Shape {
	const k = h / 721;
	const middle = { 1: 198, 2: 301.5, 3: 316.5 }[n];
	const shape = new Shape();
	let [x, y] = [0, 0];
	const px = (v: number) => (v - middle) * k;
	for (const [, step, rest = ""] of NUMERALS[n].matchAll(GLYPH_STEP)) {
		const [a = 0, b = 0, c = 0, d = 0] = rest.trim().split(" ").map(Number);
		if (step === "Q") {
			shape.quadraticCurveTo(px(a), b * k, px(c), d * k);
			[x, y] = [c, d];
			continue;
		}
		if (step === "Z") {
			shape.closePath();
			continue;
		}
		// H and V move one way only; M and L name both.
		if (step === "V") {
			y = a;
		} else {
			x = a;
		}
		if (step === "M" || step === "L") {
			y = b;
		}
		if (step === "M") {
			shape.moveTo(px(x), y * k);
		} else {
			shape.lineTo(px(x), y * k);
		}
	}
	return shape;
}

/** One laurel leaf, `size` long, its foot at the origin, pointing up. */
function leaf(size: number) {
	const geometry = new SphereGeometry(0.5, 14, 14);
	const at = geometry.getAttribute("position");
	for (let i = 0; i < at.count; i += 1) {
		const y = at.getY(i) + 0.5;
		// Widest a third of the way up, drawn out to a point.
		const taper = 1.25 - y * 0.75;
		at.setXYZ(i, at.getX(i) * taper * 0.5, y, at.getZ(i) * taper * 0.2);
	}
	geometry.computeVertexNormals();
	return geometry.scale(size, size, size);
}

/** Where up a branch the leaves begin, radians. */
const FIRST_LEAF = 0.32;

/**
 * Two laurel branches on a circle of radius `r` round (0, y), from `from`
 * radians off the bottom up each side to `to`: the stems, and `count` pairs
 * of leaves a side.
 */
export function laurel(
	{
		count,
		from = 0.22,
		r,
		size,
		to,
		y,
	}: {
		count: number;
		from?: number;
		r: number;
		size: number;
		to: number;
		y: number;
	},
	z = 0
): BufferGeometry[] {
	const out: BufferGeometry[] = [];
	for (const side of [-1, 1]) {
		const at = (a: number): [number, number, number] => [
			side * r * Math.sin(a),
			y - r * Math.cos(a),
			z,
		];
		const stem = Array.from({ length: 12 }, (_, i) =>
			at(from + ((to - from) * i) / 11)
		);
		out.push(bent(stem, 0.026));
		for (let i = 0; i <= count; i += 1) {
			const a = FIRST_LEAF + ((to - FIRST_LEAF) * i) / count;
			const [px, py] = at(a);
			// The last one is the tip, along the stem; the rest lean off it.
			for (const lean of i === count ? [0] : [-0.62, 0.62]) {
				const one = leaf(size * (1 - (i / count) * 0.22));
				one.rotateY(lean * 0.7);
				one.rotateZ(side * (a - Math.PI / 2) + lean);
				out.push(one.translate(px, py, z));
			}
		}
	}
	return out;
}

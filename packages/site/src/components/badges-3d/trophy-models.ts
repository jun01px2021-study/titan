// The guild trophies in 3D (titan#1689), built in code: a struck numeral with
// laurel for a top three week (gold, silver, bronze, each lower and plainer
// than the one before), a two-handled cup with the guild's emblem on it for a
// beaten rival, a gold scroll under a red seal for a contract at gold, and a
// laurel ring round a star in the guild's colour for a season. All stand on
// the same black plinth with a metal plate the stage engraves (badge-stage.ts).
// Every one is framed alike, so a first place is really the tallest.
import {
	type BufferGeometry,
	ExtrudeGeometry,
	type Group,
	IcosahedronGeometry,
	type Material,
	Shape,
	TorusGeometry,
	Vector3,
} from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { TROPHY_COLOR, type TrophyModel } from "./trophy-kit";
import {
	bent,
	block,
	circle,
	enamel,
	gem,
	laurel,
	metal,
	numeral,
	Pieces,
	roundRect,
	slab,
	star,
	type TrophyMetal,
	turned,
} from "./trophy-parts";

/** Every trophy's frame: the tallest one's height, the widest one's width. */
const FRAME = { h: 2.78, w: 2.2 };
/** Room under the plinth, whose front edge hangs lowest. */
const FOOT = 0.13;
/** Under the stage's bright light a colour needs this much of itself. */
const SHADE = 0.45;
/** Seen from a little above, so the plinth's top shows. */
const TILT = 0.2;

interface Base {
	d: number;
	h: number;
	w: number;
}

/** Where the stage writes: a flat plate on the plinth's front. */
export interface PlateSpec {
	at: [number, number, number];
	h: number;
	/** The metal's dark, for the engraving. */
	ink: string;
	w: number;
}

export interface TrophyBuild {
	center: Vector3;
	extras: {
		/** The enamel disc the guild's emblem goes on (the Rival Cup's). */
		emblem?: { at: [number, number, number]; size: number };
		plate: PlateSpec;
		shade: number;
		tilt: number;
	};
	ringZ: null;
	root: Group;
	size: Vector3;
}

/** The seal's reds, dark for the same reason. */
const WAX = { ribbon: "oklch(0.27 0.1 18)", seal: "oklch(0.37 0.15 22)" };

const INK: Record<TrophyMetal, string> = {
	bronze: "oklch(0.27 0.06 45)",
	gold: "oklch(0.32 0.07 75)",
	platinum: "oklch(0.3 0.03 225)",
	silver: "oklch(0.28 0.015 255)",
};

/** The black plinth with its metal foot, lip and plate. Returns its plate. */
function plinth(p: Pieces, { d, h, w }: Base, kind: TrophyMetal): PlateSpec {
	const body = metal(kind);
	p.add(enamel("oklch(0.2 0.015 262)"), block(w, h - 0.1, d, 0.06, 0.03));
	p.add(
		body,
		block(w + 0.08, 0.075, d + 0.08, 0, 0.02),
		block(w - 0.05, 0.06, d - 0.05, h - 0.06, 0.02)
	);
	const plate = { h: (h - 0.1) * 0.74, w: w * 0.84 };
	const y = 0.065 + (h - 0.12) / 2;
	const face = slab(roundRect(plate.w, plate.h, 0.035), 0.05, 0.014);
	p.add(metal(kind, 0), face.translate(0, y, d / 2 + 0.01));
	return { ...plate, at: [0, y, d / 2 + 0.036], ink: INK[kind] };
}

/** Three stones in metal settings along the front of a step. */
function stones(p: Pieces, setting: Material, y: number, z: number) {
	const cut = gem(TROPHY_COLOR);
	for (const x of [-0.42, 0, 0.42]) {
		p.add(setting, new TorusGeometry(0.062, 0.016, 10, 28).translate(x, y, z));
		p.add(
			cut,
			new IcosahedronGeometry(0.066).scale(1, 1, 0.8).translate(x, y, z)
		);
	}
}

/** First: a gold 1 on two steps, full laurel, a star over it, stones. */
function first(p: Pieces) {
	const plate = plinth(p, { d: 1.12, h: 0.52, w: 1.72 }, "gold");
	const gold = metal("gold");
	p.add(gold, block(1.22, 0.2, 0.74, 0.52));
	stones(p, gold, 0.62, 0.375);
	p.add(gold, slab(numeral(1, 1.1), 0.36, 0.035).translate(0, 0.72, 0));
	p.add(
		gold,
		...laurel({ count: 7, r: 0.86, size: 0.36, to: 2.55, y: 1.5 }, -0.02)
	);
	p.add(gold, slab(star(0.27), 0.14, 0.035).translate(0, 2.3, 0));
	return plate;
}

/** Second: a silver 2 on one step, laurel to its shoulders. */
function second(p: Pieces) {
	const plate = plinth(p, { d: 1.02, h: 0.48, w: 1.6 }, "silver");
	const silver = metal("silver");
	p.add(silver, block(1.14, 0.11, 0.66, 0.48));
	p.add(silver, slab(numeral(2, 1), 0.32, 0.03).translate(0, 0.59, 0));
	p.add(
		silver,
		...laurel({ count: 5, r: 0.8, size: 0.32, to: 1.85, y: 1.32 }, -0.02)
	);
	return plate;
}

/** Third: a bronze 3, no laurel. */
function third(p: Pieces) {
	const plate = plinth(p, { d: 0.96, h: 0.46, w: 1.5 }, "bronze");
	const bronze = metal("bronze");
	p.add(bronze, block(1.06, 0.08, 0.6, 0.46));
	p.add(bronze, slab(numeral(3, 0.96), 0.32, 0.03).translate(0, 0.545, 0));
	return plate;
}

const BOWL: [number, number][] = [
	[0.1, 1.04],
	[0.24, 1.07],
	[0.42, 1.2],
	[0.53, 1.44],
	[0.565, 1.72],
	[0.6, 1.98],
	[0.655, 2.12],
];
const LINING: [number, number][] = [
	[0.62, 2.11],
	[0.56, 1.98],
	[0.52, 1.72],
	[0.46, 1.44],
	[0.3, 1.22],
	[0, 1.16],
];

/** A level ring round the cup at height `y`. */
const hoop = (r: number, thick: number, y: number) =>
	new TorusGeometry(r, thick, 14, 72).rotateX(Math.PI / 2).translate(0, y, 0);

/** The Rival Cup: silver and gold, two handles, the emblem on its bowl. */
function rivalCup(p: Pieces) {
	const plate = plinth(p, { d: 1.02, h: 0.48, w: 1.5 }, "gold");
	const gold = metal("gold");
	const silver = metal("silver");
	p.add(
		silver,
		turned(BOWL),
		turned([
			[0.42, 0.48],
			[0.42, 0.53],
			[0.3, 0.6],
			[0.13, 0.7],
			[0.085, 0.84],
			[0.09, 1.0],
			[0.16, 1.08],
		])
	);
	p.add(
		gold,
		turned(LINING),
		hoop(0.64, 0.035, 2.12),
		hoop(0.105, 0.055, 0.86),
		hoop(0.42, 0.03, 0.51)
	);
	for (const side of [-1, 1]) {
		p.add(
			gold,
			bent(
				[
					[side * 0.5, 1.9, 0],
					[side * 0.8, 2.04, 0],
					[side * 0.99, 1.88, 0],
					[side * 0.94, 1.6, 0],
					[side * 0.72, 1.38, 0],
					[side * 0.36, 1.27, 0],
				],
				0.05
			)
		);
	}
	// The emblem's medallion, leaning back with the bowl.
	const z = 0.6;
	const y = 1.66;
	p.add(gold, slab(circle(0.34), 0.12, 0.03).translate(0, y, z - 0.03));
	p.add(
		enamel(TROPHY_COLOR, "season"),
		slab(circle(0.285), 0.05, 0.012).translate(0, y, z + 0.02)
	);
	const at: [number, number, number] = [0, y, z + 0.047];
	return { emblem: { at, size: 0.4 }, plate };
}

/** The unrolled sheet's side view, curled back over itself at both ends. */
function sheet(w: number): BufferGeometry {
	const line: [number, number][] = [];
	const curl = (cy: number, from: number, turn: number, out: boolean) => {
		const steps = 34;
		const part: [number, number][] = [];
		for (let i = 0; i <= steps; i += 1) {
			const t = i / steps;
			const a = from + turn * t;
			const r = 0.15 - 0.075 * t;
			part.push([-0.15 + r * Math.cos(a), cy + r * Math.sin(a)]);
		}
		line.push(...(out ? part : part.reverse()));
	};
	// Up the front from the foot's roll to the head's.
	curl(0.2, 0, -Math.PI * 2.4, false);
	curl(1.42, 0, Math.PI * 2.4, true);
	const half = 0.02;
	const side = (s: number) =>
		line.map(([x, y], i): [number, number] => {
			const [ax, ay] = line[Math.max(0, i - 1)] ?? [x, y];
			const [bx, by] = line[Math.min(line.length - 1, i + 1)] ?? [x, y];
			const len = Math.hypot(bx - ax, by - ay) || 1;
			const k = (s * half) / len;
			return [x - k * (by - ay), y + k * (bx - ax)];
		});
	const shape = new Shape();
	for (const [i, [x, y]] of [...side(1), ...side(-1).reverse()].entries()) {
		if (i === 0) {
			shape.moveTo(x, y);
		} else {
			shape.lineTo(x, y);
		}
	}
	shape.closePath();
	const geometry = new ExtrudeGeometry(shape, {
		bevelEnabled: false,
		depth: w,
	});
	// Its front (the shape's +x) toward the viewer.
	geometry.translate(0, 0, -w / 2).rotateY(-Math.PI / 2);
	return toCreasedNormals(geometry, 0.7);
}

/** A contract at gold: the contract itself in gold, signed under a red seal. */
function contract(p: Pieces) {
	const plate = plinth(p, { d: 1.0, h: 0.48, w: 1.6 }, "gold");
	const gold = metal("gold");
	const y = 0.5;
	p.add(gold, sheet(1.18).translate(0, y, 0.1));
	// The rolls' rods.
	for (const at of [0.2, 1.42]) {
		p.add(
			gold,
			bent(
				[
					[-0.7, y + at, -0.05],
					[0, y + at, -0.05],
					[0.7, y + at, -0.05],
				],
				0.05
			),
			...[-0.72, 0.72].map((x) =>
				slab(circle(0.075), 0.07, 0.02)
					.rotateY(Math.PI / 2)
					.translate(x, y + at, -0.05)
			)
		);
	}
	const ink = metal("gold", 2);
	for (const [x, at, w] of [
		[0, 1.24, 0.62],
		[0, 1.06, 0.9],
		[0, 0.93, 0.9],
		[-0.13, 0.8, 0.64],
		[-0.25, 0.46, 0.4],
	] as const) {
		const h = at === 1.24 ? 0.085 : 0.045;
		const line = slab(roundRect(w, h, h / 2.2), 0.03, 0.008);
		p.add(ink, line.translate(x, y + at, 0.125));
	}
	const seal: [number, number, number] = [0.29, y + 0.5, 0.15];
	const tails = new Shape();
	tails.moveTo(-0.16, 0);
	tails.lineTo(-0.2, -0.42);
	tails.lineTo(-0.11, -0.35);
	tails.lineTo(-0.03, -0.44);
	tails.lineTo(0, -0.1);
	tails.lineTo(0.03, -0.44);
	tails.lineTo(0.11, -0.35);
	tails.lineTo(0.2, -0.42);
	tails.lineTo(0.16, 0);
	const [sx, sy] = seal;
	p.add(enamel(WAX.ribbon), slab(tails, 0.03, 0.008).translate(sx, sy, 0.135));
	p.add(gold, slab(scalloped(0.245), 0.08, 0.02).translate(...seal));
	p.add(
		enamel(WAX.seal),
		slab(circle(0.185), 0.06, 0.016).translate(sx, sy, 0.18)
	);
	p.add(
		metal("gold", 0),
		slab(star(0.12), 0.04, 0.01).translate(sx, sy, 0.215)
	);
	return plate;
}

function scalloped(r: number): Shape {
	const shape = new Shape();
	for (let i = 0; i <= 96; i += 1) {
		const a = (i / 96) * Math.PI * 2;
		const at = r * (1 + 0.045 * Math.cos(a * 12));
		if (i === 0) {
			shape.moveTo(at, 0);
		} else {
			shape.lineTo(at * Math.cos(a), at * Math.sin(a));
		}
	}
	return shape;
}

/** A season: a platinum laurel ring round a star in the guild's colour. */
function season(p: Pieces) {
	const plate = plinth(p, { d: 1.02, h: 0.48, w: 1.56 }, "platinum");
	const platinum = metal("platinum");
	p.add(platinum, block(0.7, 0.13, 0.52, 0.48));
	p.add(
		platinum,
		...laurel({ count: 8, from: 0.03, r: 0.82, size: 0.34, to: 2.75, y: 1.6 })
	);
	p.add(metal("gold"), slab(star(0.6), 0.2, 0.04).translate(0, 1.58, 0));
	p.add(
		enamel(TROPHY_COLOR, "season"),
		slab(star(0.47), 0.27, 0.03).translate(0, 1.58, 0)
	);
	// What the star stands on.
	p.add(
		platinum,
		bent(
			[
				[0, 0.55, 0],
				[0, 0.85, 0],
				[0, 1.25, 0],
			],
			0.06
		)
	);
	return plate;
}

type Made = Pick<TrophyBuild["extras"], "emblem" | "plate">;

const BUILD: Record<TrophyModel, (p: Pieces) => Made | PlateSpec> = {
	"gold-contract": contract,
	"rival-cup": rivalCup,
	season,
	"week-1": first,
	"week-2": second,
	"week-3": third,
};

/** A trophy's model, standing on the frame's foot. */
export function buildTrophy(kind: TrophyModel): TrophyBuild {
	const pieces = new Pieces();
	const made = BUILD[kind](pieces);
	const parts = "plate" in made ? made : { plate: made };
	const root = pieces.build();
	root.updateMatrixWorld(true);
	return {
		center: new Vector3(0, FRAME.h / 2 - FOOT, 0),
		extras: { ...parts, shade: SHADE, tilt: TILT },
		ringZ: null,
		root,
		size: new Vector3(FRAME.w, FRAME.h, 1.1),
	};
}

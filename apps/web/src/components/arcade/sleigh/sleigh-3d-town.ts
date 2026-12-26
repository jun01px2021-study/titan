/**
 * Smissmas Sleigh Run in 3D: the town under the sleigh. A house stands under
 * every chimney of the route, others fill the street and both sides, with
 * snowy pines between them. The whole town of a route is laid out once, by its
 * numbers alone; only what is near is drawn.
 *
 * Scene space: x across the street, y up, and the route runs to -z, so the
 * camera has what comes next in front of it.
 */
import type { SleighItem } from "@hype/contracts/sleigh-course";
import { SLEIGH } from "@hype/contracts/sleigh-rules";
import type { StageKit } from "@hype/tf-stage";
import type * as Three from "three";
import {
	type Crowd,
	createCrowd,
	type Shape,
	type ShapeStock,
} from "../farm/defence/defence-3d-shapes";
import { hash } from "./sleigh-3d-art";
import {
	CHIMNEY,
	GROUND,
	HOUSE_TINTS,
	HOUSES,
	PINE,
	SENTRY,
	SNOWMAN,
	TOWER,
} from "./sleigh-3d-spec";

type Kit = typeof Three;

/** One row of houses to the next, along the route and across it. */
const ROW = 10.5;
const LANE = 13;
/** The middle of the street has no roof higher than this. */
const LOW_ROOF = -2.6;
/** Metres a chimney shows above its roof. */
const STANDS = 1.9;
/** Here the square begins that the tree stands in. */
const SQUARE = SLEIGH.routeLength + 60;
/** The town is laid out again after this many metres. */
const STEP = 6;

/** A house baked once, with the spot on its roof a chimney stands on and the
 * places on its walls that have a window. */
interface House {
	perch: { x: number; y: number; z: number };
	ridge: number;
	shape: Shape;
	windows: readonly Three.Matrix4[];
}

type PlaceKind = "chimney" | "pine" | "sentry" | "snowman" | "stack" | "tower";

interface Place {
	at: Three.Matrix4;
	colour: Three.Color;
	/** Which crowd it is drawn with: a house by its number, or a thing. */
	crowd: PlaceKind | number;
	/** How far along the route. */
	z: number;
}

/** The probe that finds roofs and walls: rays through a baked shape. */
function createProbe(THREE: Kit, shape: Shape) {
	const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
	const root = new THREE.Group();
	for (const { geometry } of shape.parts) {
		root.add(new THREE.Mesh(geometry, material));
	}
	root.updateMatrixWorld(true);
	const ray = new THREE.Raycaster();
	const from = new THREE.Vector3();
	const way = new THREE.Vector3();
	const cast = (
		x: number,
		y: number,
		z: number,
		dx: number,
		dy: number,
		dz: number
	) => {
		ray.set(from.set(x, y, z), way.set(dx, dy, dz));
		return ray.intersectObject(root, true)[0];
	};
	return { cast, dispose: () => material.dispose() };
}

/** A window on a wall that a ray along `dx`, `dz` met, when that stands
 * upright. */
function paneOn(
	THREE: Kit,
	{ face, point }: Three.Intersection,
	dx: number,
	dz: number
): Three.Matrix4 | null {
	if (!face || Math.abs(face.normal.y) > 0.3) {
		return null;
	}
	// The side of the wall the ray came from.
	const out = face.normal.clone();
	if (out.x * dx + out.z * dz > 0) {
		out.negate();
	}
	out.setY(0).normalize();
	return new THREE.Matrix4().compose(
		point.clone().addScaledVector(out, 0.07),
		new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), out),
		new THREE.Vector3(0.95, 1.25, 1)
	);
}

/** Lit windows on the walls that face the camera and the street: where a ray
 * meets a wall that stands upright, a warm pane is hung on it. */
function findWindows(
	THREE: Kit,
	cast: ReturnType<typeof createProbe>["cast"],
	box: Three.Box3
): Three.Matrix4[] {
	const found: Three.Matrix4[] = [];
	const size = box.getSize(new THREE.Vector3());
	/** From outside, straight at a wall. */
	const look = (along: number, y: number, dx: number, dz: number) =>
		dx === 0
			? cast(along, y, 40, dx, 0, dz)
			: cast(-dx * 40, y, along, dx, 0, dz);
	const sides = [
		{ across: size.x, dx: 0, dz: -1 },
		{ across: size.z, dx: -1, dz: 0 },
		{ across: size.z, dx: 1, dz: 0 },
	];
	for (const [side, { across, dx, dz }] of sides.entries()) {
		for (const high of [0.2, 0.42, 0.6]) {
			const count = Math.max(1, Math.round(across / 3.4));
			for (let i = 0; i < count; i += 1) {
				const along = ((i + 0.5) / count - 0.5) * across * 0.8;
				const y = box.min.y + size.y * high;
				const hit = look(along, y, dx, dz);
				const pane =
					hit && hash(i + side * 7, high) >= 0.25
						? paneOn(THREE, hit, dx, dz)
						: null;
				if (pane) {
					found.push(pane);
				}
			}
		}
	}
	return found;
}

/** The highest spot of the roof that is wide enough for a chimney. */
function findPerch(
	cast: ReturnType<typeof createProbe>["cast"],
	box: Three.Box3
): House["perch"] {
	const best = { x: 0, y: 0, z: 0 };
	const down = (x: number, z: number) => cast(x, 60, z, 0, -1, 0)?.point.y ?? 0;
	for (let i = 0; i <= 8; i += 1) {
		for (let j = 0; j <= 8; j += 1) {
			const x = (i / 8 - 0.5) * (box.max.x - box.min.x) * 0.7;
			const z = (j / 8 - 0.5) * (box.max.z - box.min.z) * 0.7;
			const y = Math.min(
				down(x - 0.7, z),
				down(x + 0.7, z),
				down(x, z - 0.7),
				down(x, z + 0.7)
			);
			if (y > best.y) {
				Object.assign(best, { x, y, z });
			}
		}
	}
	return best;
}

async function loadHouse(
	THREE: Kit,
	stock: ShapeStock,
	look: (typeof HOUSES)[number]
): Promise<House> {
	const shape = await stock.pieces([
		{
			at: [0, 0, 0],
			height: look.height,
			model: look.model,
			width: look.wide,
		},
	]);
	const probe = createProbe(THREE, shape);
	const box = new THREE.Box3();
	for (const { geometry } of shape.parts) {
		geometry.computeBoundingBox();
		if (geometry.boundingBox) {
			box.union(geometry.boundingBox);
		}
	}
	const house = {
		perch: findPerch(probe.cast, box),
		ridge: box.max.y,
		shape,
		windows: findWindows(THREE, probe.cast, box),
	};
	probe.dispose();
	return house;
}

/** What stands on a roof: everything of the route that cannot fly. */
const STANDING = {
	chimney: "chimney",
	naughty: "chimney",
	stack: "stack",
	tower: "tower",
	turret: "sentry",
} as const;
type StandingKind = keyof typeof STANDING;

const isStanding = (kind: string): kind is StandingKind => kind in STANDING;

const DARK = 0x6a_5f_6e;

/** Whether a house of the route stands here already. */
const isTaken = (taken: readonly SleighItem[], x: number, z: number) =>
	taken.some((item) => Math.abs(item.z - z) < 9 && Math.abs(item.x - x) < 10.5);

export interface Town {
	dispose: () => void;
	/** Lays the town out for a route. */
	lay: (items: readonly SleighItem[]) => void;
	/** Shows what is near `z` metres along the route. */
	look: (z: number) => void;
	/** Where a sentry's rockets leave it. */
	muzzle: number;
	/** From the next look on nothing further than `metres` is drawn. */
	reach: (metres: number) => void;
}

export async function createTown(
	{ THREE }: StageKit,
	parent: Three.Object3D,
	stock: ShapeStock,
	{ far, phone }: { far: number; phone: boolean }
): Promise<Town> {
	const thing = (model: string, height: number, width?: number, turn = 0) =>
		stock.pieces([{ at: [0, 0, 0], height, model, turn, width }]);
	const [houses, chimney, stack, tower, sentry, pine, snowman] =
		await Promise.all([
			Promise.all(HOUSES.map((look) => loadHouse(THREE, stock, look))),
			thing(CHIMNEY, 4.4, 2.4),
			thing(CHIMNEY, 8.6, 2.3),
			thing(TOWER, 11.6, 5.4),
			thing(SENTRY, 2.7, 3),
			thing(PINE, 12.5),
			thing(SNOWMAN, 3),
		]);
	const crowds = new Map<Place["crowd"], Crowd>();
	const gather = (key: Place["crowd"], shape: Shape, most: number) => {
		const parts = [...shape.parts, ...(shape.head?.parts ?? [])];
		crowds.set(key, createCrowd(THREE, parent, parts, most, false));
	};
	for (const [index, house] of houses.entries()) {
		gather(index, house.shape, 70);
	}
	gather("chimney", chimney, 24);
	gather("stack", stack, 12);
	gather("tower", tower, 12);
	gather("sentry", sentry, 12);
	gather("pine", pine, phone ? 14 : 26);
	gather("snowman", snowman, 8);

	const pane = {
		geometry: new THREE.PlaneGeometry(1, 1),
		material: new THREE.MeshBasicMaterial({ toneMapped: false }),
	};
	const panes = createCrowd(THREE, parent, [pane], phone ? 500 : 1100, false);
	const paneAt = new THREE.Matrix4();
	const lamps = [0xff_c8_6a, 0xff_b0_4a, 0xff_dd_9a].map(
		(tint) => new THREE.Color(tint)
	);
	const dark = new THREE.Color(DARK);
	const white = new THREE.Color(0xff_ff_ff);
	const tints = HOUSE_TINTS.map((tint) => new THREE.Color(tint));

	const up = new THREE.Vector3(0, 1, 0);
	const place = (x: number, y: number, z: number, turn = 0, size = 1) =>
		new THREE.Matrix4().compose(
			new THREE.Vector3(x, y, -z),
			new THREE.Quaternion().setFromAxisAngle(up, turn),
			new THREE.Vector3(size, size, size)
		);

	let places: Place[] = [];
	let shown = Number.NaN;
	let seen = far;

	/** A house with its chimney's spot at `x`, `z` and its roof there at `y`. */
	function underRoof(x: number, y: number, z: number, seed: number): Place {
		const roofs = HOUSES.flatMap(({ roof }, index) => (roof ? [index] : []));
		const crowd = roofs[Math.floor(hash(seed, 21) * roofs.length)] ?? 0;
		const { perch } = houses[crowd] as House;
		const turn = hash(seed, 22) < 0.5 ? 0 : Math.PI;
		const flip = turn === 0 ? 1 : -1;
		return {
			at: place(x - perch.x * flip, y - perch.y, z + perch.z * flip, turn),
			colour: tints[Math.floor(hash(seed, 23) * tints.length)] ?? white,
			crowd,
			z,
		};
	}

	/** What the route needs: a house, and on it what the player meets. */
	function standing(item: SleighItem, kind: StandingKind, seed: number) {
		const thingKind = STANDING[kind];
		const roof = kind === "stack" ? -3.4 : -STANDS;
		const turn = Math.floor(hash(seed, 24) * 4) * (Math.PI / 2);
		const foot = { chimney: -4.35, sentry: roof, stack: -4.5, tower: -3.1 };
		places.push(underRoof(item.x, roof, item.z, seed), {
			at: place(item.x, foot[thingKind], item.z, kind === "turret" ? 0 : turn),
			colour: thingKind === "stack" ? dark : white,
			crowd: thingKind,
			z: item.z,
		});
	}

	/** One house, lower next to the street than far from it. */
	function build(x: number, z: number, seed: number, lane: number) {
		const crowd = Math.floor(hash(seed, 5) * houses.length);
		const { ridge } = houses[crowd] as House;
		const top =
			Math.abs(lane) <= 1
				? LOW_ROOF - hash(seed, 6) * 2.4
				: -0.6 + hash(seed, 6) * 2.6 + Math.abs(lane) * 0.7;
		places.push({
			at: place(
				x,
				top - ridge,
				z,
				Math.floor(hash(seed, 7) * 4) * (Math.PI / 2)
			),
			colour: tints[Math.floor(hash(seed, 8) * tints.length)] ?? white,
			crowd,
			z,
		});
	}

	/** The rest of the town: one house or pine a cell, none where the route
	 * already has a house. */
	function fill(row: number, lane: number, taken: readonly SleighItem[]) {
		const seed = row * 31 + lane * 7;
		const x = lane * LANE + (hash(seed, 1) - 0.5) * 3;
		const z = row * ROW + (hash(seed, 2) - 0.5) * 3 + (lane % 2) * (ROW / 2);
		const middle = Math.abs(lane) <= 1;
		// Round the tree at the end is a square, with pines on the way to it.
		const square = z > SQUARE;
		if ((square && lane === 0) || (middle && isTaken(taken, x, z))) {
			return;
		}
		const pick = hash(seed, 3);
		if (pick < (middle ? 0.3 : 0.2) || (square && middle)) {
			const size = middle ? 0.62 : 0.8 + hash(seed, 4) * 0.4;
			places.push({
				at: place(x, GROUND - 0.3, z, pick * 40, size),
				colour: white,
				crowd: "pine",
				z,
			});
			return;
		}
		build(x, z, seed, lane);
		if (middle && pick > 0.93) {
			places.push({
				at: place(x + 6, GROUND, z, pick * 20),
				colour: white,
				crowd: "snowman",
				z,
			});
		}
	}

	function lay(items: readonly SleighItem[]) {
		places = [];
		const stands = items.filter(({ kind }) => isStanding(kind));
		for (const [index, item] of stands.entries()) {
			if (isStanding(item.kind)) {
				standing(item, item.kind, index);
			}
		}
		const end = (items.at(-1)?.z ?? 0) + far + 60;
		const wide = phone ? 2 : 3;
		for (let row = -3; row * ROW < end; row += 1) {
			for (let lane = -wide; lane <= wide; lane += 1) {
				const z = row * ROW;
				fill(
					row,
					lane,
					stands.filter((item) => Math.abs(item.z - z) < 20)
				);
			}
		}
		places.sort((a, b) => a.z - b.z);
		shown = Number.NaN;
	}

	/** Two thirds of a house's windows are lit. */
	function light(at: Three.Matrix4, { windows }: House, seed: number) {
		for (const [index, window] of windows.entries()) {
			if (hash(index, seed) > 0.35) {
				panes.add(
					paneAt.multiplyMatrices(at, window),
					lamps[index % lamps.length]
				);
			}
		}
	}

	function draw(z: number) {
		for (const crowd of crowds.values()) {
			crowd.start();
		}
		panes.start();
		for (const { at, colour, crowd, z: there } of places) {
			if (there < z - 16) {
				continue;
			}
			if (there > z + seen) {
				break;
			}
			crowds.get(crowd)?.add(at, colour);
			if (typeof crowd === "number" && there < z + seen * 0.75) {
				light(at, houses[crowd] as House, Math.round(there));
			}
		}
		for (const crowd of crowds.values()) {
			crowd.end();
		}
		panes.end();
	}

	return {
		dispose() {
			for (const crowd of crowds.values()) {
				crowd.dispose();
			}
			panes.dispose();
			pane.geometry.dispose();
			pane.material.dispose();
		},
		lay,
		look(z) {
			const step = Math.floor(z / STEP);
			if (step !== shown) {
				shown = step;
				draw(step * STEP);
			}
		},
		muzzle: -STANDS + 2,
		reach(metres) {
			seen = Math.min(far, metres);
		},
	};
}

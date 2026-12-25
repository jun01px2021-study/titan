/**
 * Farm defence in 3D: the crops on their tiles, and what they do. A Sentry
 * Squash turns its gun and fires, a Jarate Cabbage throws, Rocket Peppers let
 * a rocket go, a Sapper Vine sparks and a Payload Pumpkin goes up with
 * everything round it. Field space, in metres.
 */
import {
	cropX,
	type FieldCrop,
	type FieldEffect,
	type FieldRobot,
} from "@hype/contracts/farm-defence-game";
import {
	DEFENCE_CROP_IDS,
	DEFENCE_CROPS,
	type DefenceCropId,
} from "@hype/contracts/farm-defence-rules";
import type * as Three from "three";

import { CROP_LOOKS } from "./defence-3d-crop-looks";
import type { DefenceFx } from "./defence-3d-fx";
import type { DefenceMarks } from "./defence-3d-marks";
import {
	type Crowd,
	createCrowd,
	type Shape,
	type ShapeStock,
} from "./defence-3d-shapes";
import { xAt, zAt } from "./defence-3d-view";
import type { DefenceChanges } from "./defence-changes";

/** The most crops of one kind and level: every tile. */
const MOST = 40;
/** Seconds a new crop takes to come up. */
const GROW = 0.45;
/** Seconds a crop jumps back when it fires. */
const KICK = 0.22;
/** How long a rocket and a jar are in the air, seconds. */
const ROCKET_S = 0.24;
const JAR_S = 0.34;
/** How far before a crop's middle its level lies: on its own soil, where the
 * crop in the next lane does not reach. */
const LEVEL_Z = 0.22;
/** How far a robot can be before a squash looks up at it, tiles. */
const { range: SQUASH_RANGE } = DEFENCE_CROPS.squash;

interface Standing {
	/** Seconds since it was planted or raised. */
	age: number;
	aim: number;
	crop: FieldCrop;
	/** Seconds since it fired, and since it was hit. */
	fired: number;
	hit: number;
	want: number;
}

interface Stand {
	body: Crowd;
	head: Crowd | null;
	shape: Shape;
	/** How high it reaches, metres. */
	top: number;
}

/** Where a robot is drawn now, or null when it is gone. */
export type FindRobot = (
	lane: number,
	x: number
) => { height: number; x: number } | null;

export interface DefenceCrops {
	/** Draws the crops one by one, each alone, for the belt's pictures. */
	alone: (id: DefenceCropId | null) => void;
	dispose: () => void;
	/** What the crops did since the last tick. */
	play: (changes: DefenceChanges, find: FindRobot) => void;
	set: (crops: readonly FieldCrop[], robots: readonly FieldRobot[]) => void;
	step: (dt: number, t: number, marks: DefenceMarks | null) => void;
}

const key = (id: DefenceCropId, level: number) => `${id}${level}`;

/** Grows past its size and settles. */
function growth(age: number): number {
	const k = Math.min(1, age / GROW);
	return k < 0.7 ? 0.35 + (k / 0.7) * 0.77 : 1.12 - ((k - 0.7) / 0.3) * 0.12;
}

/** The yaw a gun turns to for a target: ahead of it is 0, behind it a half
 * turn. */
function aimAt(crop: FieldCrop, robots: readonly FieldRobot[]): number | null {
	const mine = cropX(crop.tile);
	let near: number | null = null;
	for (const { lane, x } of robots) {
		const far = x - mine;
		if (
			lane === crop.lane &&
			Math.abs(far) <= SQUASH_RANGE * 1000 &&
			(near === null || Math.abs(far) < Math.abs(near))
		) {
			near = far;
		}
	}
	if (near === null) {
		return null;
	}
	return near < -200 ? Math.PI : 0;
}

export async function createDefenceCrops(
	THREE: typeof Three,
	parent: Three.Object3D,
	stock: ShapeStock,
	fx: DefenceFx,
	{ shadows, still }: { shadows: boolean; still: boolean }
): Promise<DefenceCrops> {
	const stands = new Map<string, Stand>();
	await Promise.all(
		DEFENCE_CROP_IDS.flatMap((id) =>
			CROP_LOOKS[id].map(async (look, index) => {
				const shape = await stock.pieces(look.pieces, look.aims);
				stands.set(key(id, index + 1), {
					body: createCrowd(THREE, parent, shape.parts, MOST, shadows),
					head: shape.head
						? createCrowd(THREE, parent, shape.head.parts, MOST, shadows)
						: null,
					shape,
					top: Math.max(...look.pieces.map(({ at, height }) => at[1] + height)),
				});
			})
		)
	);
	const live = new Map<number, Standing>();

	const place = new THREE.Vector3();
	const size = new THREE.Vector3();
	const euler = new THREE.Euler();
	const turn = new THREE.Quaternion();
	const matrix = new THREE.Matrix4();
	const swing = new THREE.Matrix4();
	const headAt = new THREE.Matrix4();
	const colour = new THREE.Color();
	const spot = new THREE.Vector3();

	const restart = () => {
		for (const { body, head } of stands.values()) {
			body.start();
			head?.start();
		}
	};
	const finish = () => {
		for (const { body, head } of stands.values()) {
			body.end();
			head?.end();
		}
	};

	/** Draws one crop: `aim` is where its gun points. */
	function put(stand: Stand, aim: number, tint?: Three.Color) {
		stand.body.add(matrix, tint);
		if (stand.head && stand.shape.head) {
			const { pivot } = stand.shape.head;
			headAt
				.copy(matrix)
				.multiply(swing.makeTranslation(pivot.x, pivot.y, pivot.z))
				.multiply(swing.makeRotationY(aim))
				.multiply(swing.makeTranslation(-pivot.x, -pivot.y, -pivot.z));
			stand.head.add(headAt, tint);
		}
	}

	/** The point a crop's shots leave from. */
	const muzzleOf = ({ kind, lane, level, tile }: FieldCrop, back = false) => {
		const [x, y, z] = CROP_LOOKS[kind][level - 1]?.muzzle ?? [0, 0.5, 0];
		return new THREE.Vector3(
			xAt(cropX(tile)) + (back ? -x : x),
			y,
			zAt(lane) + z
		);
	};

	function findCrop(effect: FieldEffect): Standing | null {
		for (const standing of live.values()) {
			const { lane, tile } = standing.crop;
			if (lane === effect.lane && cropX(tile) === (effect.from ?? effect.x)) {
				return standing;
			}
		}
		return null;
	}

	/** One shot, throw, rocket or spark of a crop. */
	function act(effect: FieldEffect, find: FindRobot) {
		const standing = findCrop(effect);
		if (!standing) {
			return;
		}
		const { crop } = standing;
		const robot = find(effect.lane, effect.x);
		const target = new THREE.Vector3(
			robot?.x ?? xAt(effect.x),
			(robot?.height ?? 1.2) * 0.6,
			zAt(effect.lane)
		);
		const from = muzzleOf(crop, effect.x < cropX(crop.tile) - 200);
		standing.fired = 0;
		if (effect.kind === "shot") {
			fx.flash(from, 0.42);
			for (let i = 0; i < crop.level; i += 1) {
				spot.copy(from).setZ(from.z + (i - (crop.level - 1) / 2) * 0.1);
				fx.tracer(spot, target, undefined, 0.035, i * 0.035);
			}
			fx.sparks(target, 3);
		} else if (effect.kind === "rocket") {
			fx.flash(from, 0.5);
			fx.rocket(from, target, ROCKET_S, () => fx.boom(target, 1.35));
		} else if (effect.kind === "soak") {
			target.y = 0.5;
			fx.lob("jar", from, target, JAR_S, () => fx.soak(target));
		} else if (effect.kind === "sap") {
			fx.zap(from, robot ? target : undefined);
		}
	}

	/** Its level under it, and what is left of it when it was hit. */
	function mark({ crop }: Standing, top: number, marks: DefenceMarks) {
		if (crop.level > 1) {
			spot.set(place.x, 0.04, place.z + LEVEL_Z);
			marks.level(spot, crop.level);
		}
		if (crop.hp < crop.maxHp) {
			spot.set(place.x, top + 0.25, place.z);
			marks.bar(spot, crop.hp / crop.maxHp, 0.8, false);
		}
	}

	/** Stands `place`, `turn` and `size` as the crop is now; answers its pain. */
	function pose(standing: Standing, t: number): number {
		const { crop } = standing;
		const kick = Math.max(0, 1 - standing.fired / KICK);
		const pain = Math.max(0, 1 - standing.hit / 0.3);
		const sway = still ? 0 : Math.sin(t * 1.7 + crop.id * 1.9) * 0.025;
		const grown = growth(standing.age);
		const armed = crop.kind === "squash" ? 0 : kick;
		place.set(
			xAt(cropX(crop.tile)) - kick * 0.06,
			0,
			zAt(crop.lane) + (still ? 0 : Math.sin(t * 60) * pain * 0.03)
		);
		turn.setFromEuler(euler.set(0, 0, sway + armed * 0.16));
		size.set(
			grown * (1 + armed * 0.08),
			grown * (1 - armed * 0.12),
			grown * (1 + armed * 0.08)
		);
		return pain;
	}

	/** Moves one crop on and draws it. */
	function stepCrop(standing: Standing, dt: number, t: number) {
		const { crop } = standing;
		const stand = stands.get(key(crop.kind, crop.level));
		if (!stand) {
			return null;
		}
		standing.age += dt;
		standing.fired += dt;
		standing.hit += dt;
		// With nothing to shoot at the gun looks along its lane.
		const idle = still ? 0 : Math.sin(t * 0.8 + crop.id) * 0.6;
		const want = Number.isNaN(standing.want) ? idle : standing.want;
		standing.aim += (want - standing.aim) * Math.min(1, dt * 12);
		const pain = pose(standing, t);
		matrix.compose(place, turn, size);
		put(stand, standing.aim, colour.setRGB(1 + pain, 1, 1 - pain * 0.4));
		return stand;
	}

	return {
		alone(id) {
			restart();
			const stand = id ? stands.get(key(id, 1)) : undefined;
			if (stand) {
				put(stand, 0, undefined);
			}
			finish();
		},
		dispose() {
			for (const { body, head } of stands.values()) {
				body.dispose();
				head?.dispose();
			}
		},
		play(changes, find) {
			for (const effect of changes.effects) {
				act(effect, find);
			}
			for (const crop of changes.brokenCrops) {
				spot.set(xAt(cropX(crop.tile)), 0, zAt(crop.lane));
				if (crop.kind === "pumpkin") {
					fx.burst(spot, 2.6);
				} else {
					fx.boom(spot.setY(0.2), 1.1);
				}
			}
			for (const crop of [...changes.planted, ...changes.dug]) {
				fx.dust(spot.set(xAt(cropX(crop.tile)), 0, zAt(crop.lane)), 0.9);
			}
			for (const crop of changes.raised) {
				spot.set(xAt(cropX(crop.tile)), 0.5, zAt(crop.lane));
				fx.sparks(spot, 12, undefined, 2);
				fx.flash(spot, 1.1, undefined, 0.2);
			}
			for (const [id, standing] of live) {
				if (changes.hurt.has(id)) {
					standing.hit = 0;
				}
			}
		},
		set(crops, robots) {
			const seen = new Set<number>();
			for (const crop of crops) {
				seen.add(crop.id);
				const standing = live.get(crop.id);
				if (standing) {
					if (crop.level > standing.crop.level) {
						standing.age = 0;
					}
					standing.crop = crop;
				} else {
					live.set(crop.id, {
						age: 0,
						aim: 0,
						crop,
						fired: 9,
						hit: 9,
						want: 0,
					});
				}
			}
			for (const id of live.keys()) {
				if (!seen.has(id)) {
					live.delete(id);
				}
			}
			for (const standing of live.values()) {
				if (standing.crop.kind === "squash") {
					standing.want = aimAt(standing.crop, robots) ?? Number.NaN;
				}
			}
		},
		step(dt, t, marks) {
			restart();
			for (const standing of live.values()) {
				const stand = stepCrop(standing, dt, t);
				if (stand && marks) {
					mark(standing, stand.top, marks);
				}
			}
			finish();
		},
	};
}

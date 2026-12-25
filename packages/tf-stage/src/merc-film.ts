// The head and shoulders of a merc in his act, as a short film (#1969): every
// moment of the clip drawn on one sheet, and one still of it. It is drawn once
// in the browser that wears the act, so nobody else needs a 3D scene to see
// him move. The camera goes with his head (film-crop.ts), and the background
// is see-through.

import type * as Three from "three";
import { CLASS_HEIGHTS, CLASS_YAW, STAGE_YAW } from "./classes";
import { outline } from "./clip-reach";
import {
	type Crop,
	FILM_COLUMNS,
	type FilmPlan,
	filmPlan,
	type HeadMoment,
	headCrops,
} from "./film-crop";
import { eyesOf } from "./killstreaks";
import type { LightId } from "./lighting";
import { actOf } from "./merc-act";
import { type BuiltMerc, buildMerc } from "./merc-build";
import { FOV } from "./merc-camera";
import { mercFrame } from "./merc-frame";
import { createMercParts } from "./merc-parts";
import type { MercSpec } from "./merc-spec";
import { createStageCore, type StageCore } from "./stage-core";
import {
	createStageEffect,
	type PlayEffect,
	type StageEffect,
} from "./stage-effect";

export interface FilmOptions {
	assetBase?: string;
	light?: LightId;
	/** Plays TF2's own effects (MercStageOptions.playEffect). */
	playEffect?: PlayEffect;
}

export interface MercFilm {
	/** The sheet of the film, its pictures in rows of FILM_COLUMNS; null for
	 * an act that holds still. */
	motion: { canvas: HTMLCanvasElement; frames: number; ms: number } | null;
	/** The moment to show where nothing moves. */
	still: HTMLCanvasElement;
}

/** The side of the still and of one picture of the film, in pixels. */
const STILL = 512;
const CELL = 256;
/** Everything is drawn at twice its size, for smooth edges. */
const FINE = 2;
/** The picture of all of him the squares are measured on. */
const FULL = 1000;
/** The height that picture holds: arms and kicks included. */
const FULL_HEIGHT = 1.65;
/** Which way he looks, on average, from straight at the viewer (radians). */
const LOOK = 0.15;
/** How much of one direction his head must keep over the clip, 0 to 1, before
 * he is turned to look at the viewer: one who spins has no front. */
const KEEPS_FRONT = 0.5;
/** The still is a moment this far into the clip, over its length, if he looks
 * at the viewer there: most start and end with him standing. */
const STILL_AT = 0.4;
/** How much of his best look at the viewer that moment needs. */
const FACING = 0.8;
/** A clip shorter than this is one pose. */
const POSE_SECONDS = 0.1;

/** Lets the page answer a click between two pictures. A page nobody looks at
 * has no clicks, and browsers slow its timers down. */
const breathe = () =>
	document.hidden
		? Promise.resolve()
		: new Promise<void>((resolve) => {
				setTimeout(resolve, 0);
			});

function square(side: number, high = side) {
	const canvas = document.createElement("canvas");
	canvas.width = side;
	canvas.height = high;
	const context = canvas.getContext("2d");
	if (!context) {
		throw new Error("No 2D canvas for the film");
	}
	context.imageSmoothingQuality = "high";
	return { canvas, context };
}

const isUnder = (node: Three.Object3D | null, top: Three.Object3D): boolean =>
	node !== null && (node === top || isUnder(node.parent, top));

/** Reads where his head, chest and hands are at the moment he shows. */
function headReader(
	{ camera, kit }: StageCore,
	built: BuiltMerc,
	head: Three.Object3D
) {
	const { THREE } = kit;
	const { root, gaze } = built;
	const worn = outline(THREE, root).filter(({ carrier }) =>
		isUnder(carrier, head)
	);
	const chest = gaze?.chest ?? root;
	const hands = ["bip_hand_L", "bip_hand_R"].flatMap(
		(name) => root.getObjectByName(name) ?? []
	);
	const at = new THREE.Vector3();
	const turn = new THREE.Quaternion();
	const seen = () => {
		at.project(camera);
		return { x: ((at.x + 1) / 2) * FULL, y: ((1 - at.y) / 2) * FULL };
	};
	const joint = (bone: Three.Object3D) => {
		bone.getWorldPosition(at);
		return seen();
	};
	return {
		/** The way his face points, as a vector in the scene. */
		front(): Three.Vector3 {
			const front = gaze?.headFront.clone() ?? new THREE.Vector3(0, 0, 1);
			return gaze
				? front.applyQuaternion(gaze.head.getWorldQuaternion(turn))
				: front;
		},
		moment(): HeadMoment {
			const box = {
				bottom: Number.NEGATIVE_INFINITY,
				left: Number.POSITIVE_INFINITY,
				right: Number.NEGATIVE_INFINITY,
				top: Number.POSITIVE_INFINITY,
			};
			const hold = ({ x, y }: { x: number; y: number }) => {
				box.bottom = Math.max(box.bottom, y);
				box.left = Math.min(box.left, x);
				box.right = Math.max(box.right, x);
				box.top = Math.min(box.top, y);
			};
			const own = joint(head);
			hold(own);
			for (const { carrier, points } of worn) {
				for (const point of points) {
					at.copy(point).applyMatrix4(carrier.matrixWorld);
					hold(seen());
				}
			}
			const middle = joint(chest);
			const up = chest.getWorldPosition(new THREE.Vector3()).y;
			return {
				box,
				chest: middle,
				hands: hands
					.filter((hand) => hand.getWorldPosition(at).y > up)
					.map(joint),
				head: own,
			};
		},
	};
}

/** How far to turn him, so that he looks at the viewer over the clip. */
function yawFor(
	fronts: readonly Three.Vector3[],
	cls: MercSpec["cls"]
): number {
	let [x, z] = [0, 0];
	for (const front of fronts) {
		x += front.x / fronts.length;
		z += front.z / fronts.length;
	}
	return Math.hypot(x, z) < KEEPS_FRONT
		? (CLASS_YAW[cls] ?? STAGE_YAW)
		: LOOK - Math.atan2(x, z);
}

/** The picture that stands for the film: near STILL_AT, with his face seen. */
export function stillMoment(
	facing: readonly number[],
	from: number,
	frames: number
): number {
	const best = Math.max(...facing.slice(from, frames));
	let found = from;
	let nearest = Number.POSITIVE_INFINITY;
	for (let index = from; index < frames; index += 1) {
		const away = Math.abs(index / frames - STILL_AT);
		// One who never looks at the viewer shows the best there is.
		const enough = best > 0 ? best * FACING : best;
		if ((facing[index] ?? 0) >= enough && away < nearest) {
			found = index;
			nearest = away;
		}
	}
	return found;
}

/** Draws one square of the picture of all of him onto the stage's canvas. */
function shooter({ camera, renderer }: StageCore, effects: StageEffect) {
	return ({ side, x, y }: Crop, pixels: number) => {
		renderer.setSize(pixels * FINE, pixels * FINE, false);
		camera.setViewOffset(FULL, FULL, x, y, side, side);
		effects.draw();
		return renderer.domElement;
	};
}

/**
 * Draws one moment into its place on the sheet. A film that ends before the
 * clip has its first pictures drawn over by the ones after its end, each a
 * little less.
 */
function stamp(
	sheet: CanvasRenderingContext2D,
	picture: HTMLCanvasElement,
	index: number,
	{ blend, frames }: FilmPlan
) {
	const cell = index % frames;
	const later = index >= frames;
	const share = cell < blend ? (cell + 1) / (blend + 1) : 1;
	sheet.globalAlpha = later ? 1 - share : share;
	sheet.globalCompositeOperation = later ? "lighter" : "source-over";
	sheet.drawImage(
		picture,
		(cell % FILM_COLUMNS) * CELL,
		Math.floor(cell / FILM_COLUMNS) * CELL,
		CELL,
		CELL
	);
}

/** Films him as he stands on the turntable. */
async function film(
	core: StageCore,
	built: BuiltMerc,
	turntable: Three.Group,
	{
		clip,
		effects,
		hold,
		spec,
	}: {
		clip: Three.AnimationClip;
		effects: StageEffect;
		hold: number | undefined;
		spec: MercSpec;
	}
): Promise<MercFilm | null> {
	const { head } = built;
	if (!head) {
		return null;
	}
	const { camera, kit } = core;
	const moves = hold === undefined && clip.duration >= POSE_SECONDS;
	const plan = moves
		? filmPlan(clip.duration)
		: {
				blend: 0,
				frames: 1,
				moments: [(hold ?? 0) * clip.duration],
				ms: 1000,
			};
	const reader = headReader(core, built, head);
	const show = (moment: number) => {
		built.seek(moment);
		turntable.updateMatrixWorld(true);
	};
	const fronts = plan.moments.map((moment) => {
		show(moment);
		return reader.front();
	});
	turntable.rotation.y = spec.yaw ?? yawFor(fronts, spec.cls);
	const up = new kit.THREE.Vector3(0, 1, 0);
	const facing = fronts.map(
		(front) => front.applyAxisAngle(up, turntable.rotation.y).z
	);
	const heads = plan.moments.map((moment) => {
		show(moment);
		return reader.moment();
	});
	const tall = CLASS_HEIGHTS[spec.cls];
	const feet = new kit.THREE.Vector3(0, 0, 0).project(camera).y;
	const top = new kit.THREE.Vector3(0, tall, 0).project(camera).y;
	const crops = headCrops(heads, {
		loops: moves && plan.blend === 0,
		perSecond: (plan.frames * 1000) / plan.ms,
		tall: ((top - feet) / 2) * FULL,
	});

	const shoot = shooter(core, effects);
	const rate = plan.ms / 1000 / plan.frames;
	const still = square(STILL);
	const stillAt = stillMoment(facing, plan.blend, plan.frames);
	const sheet = moves
		? square(CELL * FILM_COLUMNS, (CELL * plan.frames) / FILM_COLUMNS)
		: null;
	for (const [index, crop] of crops.entries()) {
		show(plan.moments[index] ?? 0);
		effects.update(index * rate);
		if (index === stillAt) {
			still.context.drawImage(shoot(crop, STILL), 0, 0, STILL, STILL);
		}
		if (sheet) {
			stamp(sheet.context, shoot(crop, CELL), index, plan);
			// biome-ignore lint/performance/noAwaitInLoops: one picture after another, so the page stays quick
			await breathe();
		}
	}
	return {
		motion: sheet && {
			canvas: sheet.canvas,
			frames: plan.frames,
			ms: plan.ms,
		},
		still: still.canvas,
	};
}

/**
 * Films the head and shoulders of this merc in his act. Null when the class
 * has no such animation: he has no other pose here than the usual one.
 */
export async function filmMerc(
	spec: MercSpec,
	{ assetBase, light, playEffect }: FilmOptions = {}
): Promise<MercFilm | null> {
	const canvas = document.createElement("canvas");
	const core = await createStageCore(canvas, FOV, {
		assetBase,
		light,
		preserveDrawingBuffer: true,
	});
	const effects = createStageEffect(core, {
		changed: () => undefined,
		playEffect,
		still: false,
	});
	let built: BuiltMerc | null = null;
	try {
		const pose = spec.pose ?? "primary";
		const parts = createMercParts(core);
		const [{ gltf }, stances, skin, loaded] = await parts.load(spec, pose);
		const act = actOf(spec.act, loaded, false);
		if (!act) {
			return null;
		}
		built = await buildMerc({
			act,
			base: core.base,
			gltf,
			items: (spec.items ?? []).map((item) =>
				typeof item === "string" ? { model: item } : item
			),
			kit: core.kit,
			load: core.load,
			pose,
			reducedMotion: false,
			skin,
			stances,
		});
		const { THREE } = core.kit;
		const tall = CLASS_HEIGHTS[spec.cls];
		const turntable = new THREE.Group();
		turntable.scale.setScalar(built.height > 0 ? tall / built.height : 1);
		turntable.add(built.root);
		core.scene.add(turntable);

		const { camera, renderer } = core;
		renderer.setPixelRatio(1);
		const { position, target } = mercFrame({
			aspect: 1,
			fov: FOV,
			height: FULL_HEIGHT,
			width: 0,
		});
		camera.aspect = 1;
		camera.position.set(...position);
		camera.lookAt(...target);
		camera.updateProjectionMatrix();
		camera.updateMatrixWorld(true);

		effects.put(spec.unusual, {
			alone: false,
			eyes: eyesOf(built.streak, spec),
			head: built.head,
			height: tall,
			root: built.root,
			scale: turntable.scale.x,
		});
		await effects.ready();
		return await film(core, built, turntable, {
			clip: act.clip,
			effects,
			hold: act.hold,
			spec,
		});
	} finally {
		effects.clear();
		built?.release();
		core.dispose();
	}
}

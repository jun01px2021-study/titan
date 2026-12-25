// Particle effects on a figure's attachments (engine.ts): the Titan+ lost
// trails, each parented to the attachment titan-plus/lost.sp names (foot_L,
// foot_R, weapon_bone_L, weapon_bone, flag). The attachment is read from the
// class model itself (its bone and offset, kept in the model's extras), so a
// class whose model has no such attachment shows nothing there, as in game,
// where the plugin skips it. A respawn effect stands at the figure's feet
// (FEET) and plays once, as titan-cosmetics/respawn.sp shows it. The particle
// player loads only when an effect is asked for; effects can change while the
// figure stays on screen.

import { Matrix4, Object3D, type Scene, Vector3 } from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";

import { dropEffect } from "@/components/worn-look/drop-effect";
import type { BodyPart, Effect } from "@/components/worn-look/fx-player";
import { findBone } from "./engine-rig";
import { type AttachedEffect, FEET } from "./look";

/** How long an effect has already been playing when it first shows. */
const WARM = 4;
/**
 * How long the last particles of an effect that stopped may live on. A few
 * never die of old age in the game's data; there they go with the effect.
 */
const LINGER = 5;
/** The moment of an effect that plays once that a still figure shows. */
const STILL = 3;

/** An attachment as a class model's extras list it. */
export interface Attachment {
	bone?: string;
	/** 3 x 4, row by row, in the bone's space and game units. */
	local: number[];
	name: string;
}

export interface FigureEffects {
	dispose: () => void;
	set: (wanted: readonly AttachedEffect[]) => void;
	/** Moves every effect to the figure's clock (seconds). */
	update: (time: number) => void;
}

/** The attachment as a point that follows its bone, or null without one. */
export function attachmentPoint(
	figure: Object3D,
	attachments: readonly Attachment[] | undefined,
	name: string
): Object3D | null {
	const found = attachments?.find((a) => a.name === name);
	const bone = found?.bone ? findBone(figure, found.bone) : null;
	if (!(found && bone) || found.local.length < 12) {
		return null;
	}
	const l = found.local;
	const point = new Object3D();
	point.name = `attachment:${name}`;
	new Matrix4()
		.set(
			l[0] ?? 1,
			l[1] ?? 0,
			l[2] ?? 0,
			l[3] ?? 0,
			l[4] ?? 0,
			l[5] ?? 1,
			l[6] ?? 0,
			l[7] ?? 0,
			l[8] ?? 0,
			l[9] ?? 0,
			l[10] ?? 1,
			l[11] ?? 0,
			0,
			0,
			0,
			1
		)
		.decompose(point.position, point.quaternion, point.scale);
	bone.add(point);
	return point;
}

/** The origin of a figure, facing the way it stands. */
export function feetPoint(figure: Object3D): Object3D {
	const point = new Object3D();
	point.name = `attachment:${FEET}`;
	// The game's axes (forward, left, up) in the model's own.
	point.quaternion.setFromRotationMatrix(
		new Matrix4().makeBasis(
			new Vector3(0, 0, 1),
			new Vector3(1, 0, 0),
			new Vector3(0, 1, 0)
		)
	);
	figure.add(point);
	return point;
}

/** The parts of a class model, from bone to bone, and how thick they are. */
const BODY: readonly [from: string, to: string, radius: number][] = [
	["bip_neck", "bip_head", 5],
	["bip_pelvis", "bip_spine_1", 7],
	["bip_spine_1", "bip_spine_3", 8],
	...["L", "R"].flatMap((side): [string, string, number][] => [
		[`bip_upperArm_${side}`, `bip_lowerArm_${side}`, 3],
		[`bip_lowerArm_${side}`, `bip_hand_${side}`, 3],
		[`bip_hip_${side}`, `bip_knee_${side}`, 4],
		[`bip_knee_${side}`, `bip_foot_${side}`, 3],
	]),
];

export function bodyOf(figure: Object3D): BodyPart[] {
	return BODY.flatMap(([a, b, radius]) => {
		const from = findBone(figure, a);
		const to = findBone(figure, b);
		return from && to ? [{ from, radius, to }] : [];
	});
}

interface Playing {
	effect: Effect;
	since: number;
	want: AttachedEffect;
}

/** Moves one effect to the figure's clock. */
function advance(
	{ effect, since, want }: Playing,
	time: number,
	moves: boolean
): void {
	const { once } = want;
	if (!once) {
		effect.update(WARM + time - since);
		return;
	}
	const t = moves ? time - since : STILL;
	effect.stopped = t >= once.seconds;
	effect.group.visible = t < once.seconds + LINGER;
	if (effect.group.visible) {
		effect.update(t);
	}
}

/**
 * Effects on `player`'s attachments, drawn in `scene`. `changed` asks for a
 * frame (a still figure draws only when something changes). `moves` is false
 * for a still figure, whose clock never runs.
 */
export function createFigureEffects(
	scene: Scene,
	player: GLTF,
	moves: boolean,
	changed: () => void
): FigureEffects {
	const points = new Map<string, Object3D | null>();
	const { attachments } = (player.parser.json.extras ?? {}) as {
		attachments?: Attachment[];
	};
	const pointOf = (name: string) => {
		if (!points.has(name)) {
			points.set(
				name,
				name === FEET
					? feetPoint(player.scene)
					: attachmentPoint(player.scene, attachments, name)
			);
		}
		return points.get(name) ?? null;
	};
	let playing: Playing[] = [];
	let shown = "";
	let round = 0;
	let now = 0;
	let gone = false;

	const clear = () => {
		for (const { effect } of playing) {
			dropEffect(effect);
		}
		playing = [];
	};

	const set = (wanted: readonly AttachedEffect[]) => {
		const key = JSON.stringify(wanted);
		if (gone || key === shown) {
			return;
		}
		shown = key;
		round += 1;
		const mine = round;
		clear();
		changed();
		const placed = wanted
			.map((want) => ({
				on: { body: want.attachment === FEET ? bodyOf(player.scene) : null },
				point: pointOf(want.attachment),
				want,
			}))
			.filter((entry) => entry.point !== null);
		if (placed.length === 0) {
			return;
		}
		import("@/components/worn-look/fx-player")
			.then(({ loadEffect }) =>
				Promise.all(
					placed.map(({ on, point, want }) =>
						// biome-ignore lint/suspicious/noNestedPromises: an effect that fails to load is left off without failing the rest
						loadEffect(want.base, want.id, scene, point ?? scene, on).catch(
							() => null
						)
					)
				)
			)
			.then((loaded) => {
				for (const [i, effect] of loaded.entries()) {
					const want = placed[i]?.want;
					if (!(effect && want)) {
						continue;
					}
					if (gone || mine !== round) {
						dropEffect(effect);
					} else {
						playing.push({ effect, since: now, want });
					}
				}
				changed();
			})
			.catch(() => undefined);
	};

	return {
		dispose: () => {
			gone = true;
			clear();
			for (const point of points.values()) {
				point?.removeFromParent();
			}
		},
		set,
		update: (time) => {
			now = time;
			for (const entry of playing) {
				advance(entry, time, moves);
			}
		},
	};
}

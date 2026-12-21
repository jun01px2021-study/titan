// Particle effects on a figure's attachments (engine.ts): the Titan+ lost
// trails, each parented to the attachment titan-plus/lost.sp names (foot_L,
// foot_R, weapon_bone_L, weapon_bone, flag). The attachment is read from the
// class model itself (its bone and offset, kept in the model's extras), so a
// class whose model has no such attachment shows nothing there, as in game,
// where the plugin skips it. The particle player loads only when an effect
// is asked for; effects can change while the figure stays on screen.

import { type Material, Matrix4, Object3D, type Scene } from "three";
import type { GLTF } from "three/addons/loaders/GLTFLoader.js";

import { isMesh } from "./engine-materials";
import { findBone } from "./engine-rig";
import type { Effect } from "./fx-player";
import type { AttachedEffect } from "./look";

/** How long an effect has already been playing when it first shows. */
const WARM = 4;

interface Attachment {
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
function attachmentPoint(player: GLTF, name: string): Object3D | null {
	const extras = (player.parser.json.extras ?? {}) as {
		attachments?: Attachment[];
	};
	const found = extras.attachments?.find((a) => a.name === name);
	const bone = found?.bone ? findBone(player.scene, found.bone) : null;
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

/** Takes an effect off the scene and gives its GPU side back. */
function drop(effect: Effect): void {
	effect.group.removeFromParent();
	effect.group.traverse((o) => {
		if (isMesh(o)) {
			o.geometry.dispose();
			(o.material as Material).dispose();
		}
	});
	for (const texture of Object.values(effect.textures)) {
		texture.dispose();
	}
}

/**
 * Effects on `player`'s attachments, drawn in `scene`. `changed` asks for a
 * frame (a still figure draws only when something changes).
 */
export function createFigureEffects(
	scene: Scene,
	player: GLTF,
	changed: () => void
): FigureEffects {
	const points = new Map<string, Object3D | null>();
	const pointOf = (name: string) => {
		if (!points.has(name)) {
			points.set(name, attachmentPoint(player, name));
		}
		return points.get(name) ?? null;
	};
	let playing: { effect: Effect; since: number }[] = [];
	let shown = "";
	let round = 0;
	let now = 0;
	let gone = false;

	const clear = () => {
		for (const { effect } of playing) {
			drop(effect);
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
			.map((want) => ({ point: pointOf(want.attachment), want }))
			.filter((entry) => entry.point !== null);
		if (placed.length === 0) {
			return;
		}
		import("./fx-player")
			.then(({ loadEffect }) =>
				Promise.all(
					placed.map(({ point, want }) =>
						// biome-ignore lint/suspicious/noNestedPromises: an effect that fails to load is left off without failing the rest
						loadEffect(want.base, want.id, scene, point ?? scene).catch(
							() => null
						)
					)
				)
			)
			.then((loaded) => {
				for (const effect of loaded) {
					if (!effect) {
						continue;
					}
					if (gone || mine !== round) {
						drop(effect);
					} else {
						playing.push({ effect, since: now });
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
			for (const { effect, since } of playing) {
				effect.update(WARM + time - since);
			}
		},
	};
}

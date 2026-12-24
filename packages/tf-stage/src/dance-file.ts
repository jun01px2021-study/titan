// Titan's own dances (titantf/titan#1696): a file says how a body moves, not
// how one class's bones do, so any class can dance it. The servers' models are
// made from the same files; scripts/game/taunt_dances.py says what is in one
// and puts it on a class the same way.

import type * as Three from "three";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import { z } from "zod";

import { fetchJsonOnce } from "./assets";
import type { ClipLibrary } from "./clips";

const FPS = 30;
const ROOT = "bip_pelvis";
/** What turns and ways are stored in: 1 is this many. */
const TURN = 32_000;
const WAY = 10_000;
const SIDES = ["L", "R"] as const;
const FEET = SIDES.flatMap((side) => [`bip_foot_${side}`, `bip_toe_${side}`]);
const IS_FOOT = /^bip_(?:foot|toe)/;

/** The bone at the other end of a limb. */
const NEXT: ReadonlyMap<string, string> = new Map(
	SIDES.flatMap((side) => [
		...(
			[
				["collar", "upperArm"],
				["upperArm", "lowerArm"],
				["lowerArm", "hand"],
				["hand", "middle_0"],
				["hip", "knee"],
				["knee", "foot"],
			] as const
		).map(
			([bone, next]) => [`bip_${bone}_${side}`, `bip_${next}_${side}`] as const
		),
		...["thumb", "index", "middle", "ring", "pinky"].flatMap((finger) =>
			[0, 1].map(
				(joint) =>
					[
						`bip_${finger}_${joint}_${side}`,
						`bip_${finger}_${joint + 1}_${side}`,
					] as const
			)
		),
	])
);

const danceSchema = z.object({
	aims: z.record(z.string(), z.tuple([z.number(), z.number(), z.number()])),
	clear: z.string(),
	frames: z.number().int().positive(),
	hips: z.string(),
	title: z.string().min(1),
	turns: z.record(z.string(), z.string()),
});

export type DanceFile = z.infer<typeof danceSchema>;

/** Base64 of little endian 16 bit numbers. */
function numbersOf(text: string, scale: number): number[] {
	const bytes = Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
	const view = new DataView(bytes.buffer);
	return Array.from(
		{ length: bytes.length / 2 },
		(_, at) => view.getInt16(at * 2, true) / scale
	);
}

/** A bone as the class stands, and in every frame of the dance. */
interface Dancer {
	/** Turns the limb from the class's stand to the dance's. */
	arm: Three.Quaternion;
	bone: Three.Object3D;
	placed: Three.Vector3[];
	stand: { place: Three.Vector3; turn: Three.Quaternion };
	turned: Three.Quaternion[];
}

/** The dance on this class's bones, one loop that ends as it began. */
export function danceClip(
	THREE: typeof Three,
	name: string,
	dance: DanceFile,
	body: Three.Object3D
): Three.AnimationClip {
	const root = body.getObjectByName(ROOT);
	if (!root) {
		throw new Error(`${name}: the model has no ${ROOT}`);
	}
	const frames = Array.from({ length: dance.frames }, (_, frame) => frame);
	const leg = root.position.y;
	const hips = numbersOf(dance.hips, WAY).map((way) => way * leg);
	const dancers = new Map<string, Dancer>();

	const vectorAt = (values: readonly number[], at: number) =>
		new THREE.Vector3(values[at * 3], values[at * 3 + 1], values[at * 3 + 2]);
	const turnsOf = (bone: string) => {
		const text = dance.turns[bone];
		if (!text) {
			return null;
		}
		const values = numbersOf(text, TURN);
		// A bone that holds still has one turn.
		const last = values.length / 3 - 1;
		return (frame: number) => {
			const turn = vectorAt(values, Math.min(frame, last));
			const w = Math.sqrt(Math.max(0, 1 - turn.lengthSq()));
			return new THREE.Quaternion(turn.x, turn.y, turn.z, w);
		};
	};

	/** How the limb stands in the dance before it moves. */
	function armOf(
		bone: Three.Object3D,
		stand: Dancer["stand"],
		up: Dancer | undefined
	): Three.Quaternion {
		const arm = up?.arm.clone() ?? new THREE.Quaternion();
		const aim = dance.aims[bone.name];
		const next = bone.children.find(
			(child) => child.name === NEXT.get(bone.name)
		);
		if (aim && next) {
			const way = next.position
				.clone()
				.applyQuaternion(stand.turn)
				.applyQuaternion(arm)
				.normalize();
			return arm.premultiply(
				new THREE.Quaternion().setFromUnitVectors(
					way,
					new THREE.Vector3(...aim).normalize()
				)
			);
		}
		return IS_FOOT.test(bone.name) ? arm.identity() : arm;
	}

	// Parents come before their children.
	root.traverse((bone) => {
		const up = bone.parent ? dancers.get(bone.parent.name) : undefined;
		const stand = {
			place: bone.position.clone(),
			turn: bone.quaternion.clone(),
		};
		if (up) {
			stand.place.applyQuaternion(up.stand.turn).add(up.stand.place);
			stand.turn.premultiply(up.stand.turn);
		}
		const arm = armOf(bone, stand, up);
		const inDance = arm.clone().multiply(stand.turn);
		const turnAt = turnsOf(bone.name);
		dancers.set(bone.name, {
			arm,
			bone,
			placed: frames.map((frame) => {
				const place = bone.position.clone();
				const [turn, from] = [up?.turned[frame], up?.placed[frame]];
				return turn && from
					? place.applyQuaternion(turn).add(from)
					: place.add(vectorAt(hips, frame));
			}),
			stand,
			turned: frames.map((frame) => {
				if (turnAt) {
					return turnAt(frame).multiply(inDance);
				}
				const turn = bone.quaternion.clone();
				const from = up?.turned[frame];
				return from ? turn.premultiply(from) : turn;
			}),
		});
	});

	// The lower foot is as far off the ground as in the dance, whatever the
	// class's legs.
	const clear = numbersOf(dance.clear, WAY);
	const feet = FEET.flatMap((foot) => dancers.get(foot) ?? []);
	const riseAt = (frame: number) =>
		feet.length > 0
			? (clear[frame] ?? 0) * leg -
				Math.min(
					...feet.map(
						({ placed, stand }) => (placed[frame]?.y ?? 0) - stand.place.y
					)
				)
			: 0;

	const loop = [...frames, 0];
	const times = loop.map((_, key) => key / FPS);
	const tracks: Three.KeyframeTrack[] = [];
	for (const { bone, placed, turned } of dancers.values()) {
		const up = bone === root ? undefined : dancers.get(bone.parent?.name ?? "");
		if (dance.turns[bone.name]) {
			const values = loop.flatMap((frame) => {
				const turn = turned[frame]?.clone() ?? new THREE.Quaternion();
				const from = up?.turned[frame];
				return (
					from ? turn.premultiply(from.clone().invert()) : turn
				).toArray();
			});
			tracks.push(
				new THREE.QuaternionKeyframeTrack(
					`${bone.name}.quaternion`,
					times,
					values
				)
			);
		}
		if (bone === root) {
			const values = loop.flatMap((frame) => {
				const place = placed[frame] ?? bone.position;
				return [place.x, place.y + riseAt(frame), place.z];
			});
			tracks.push(
				new THREE.VectorKeyframeTrack(`${ROOT}.position`, times, values)
			);
		}
	}
	return new THREE.AnimationClip(name, dance.frames / FPS, tracks);
}

/** The library, with the dance files too: a clip named by the address of its
 * file, such as "/art/taunts/moonwalk.json". One that does not load fails. */
export function withDances(
	THREE: typeof Three,
	library: ClipLibrary,
	classModel: (cls: string) => Promise<GLTF>
): ClipLibrary {
	return {
		...library,
		async clip(cls, name) {
			if (!name.endsWith(".json")) {
				return library.clip(cls, name);
			}
			const [raw, model] = await Promise.all([
				fetchJsonOnce<unknown>(name),
				classModel(cls),
			]);
			const dance = danceSchema.parse(raw);
			const clip = danceClip(THREE, name, dance, model.scene);
			return {
				clip,
				info: {
					category: "taunt",
					length: clip.duration,
					loop: true,
					name,
					title: dance.title,
				},
			};
		},
	};
}

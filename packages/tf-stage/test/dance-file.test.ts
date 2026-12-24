import { describe, expect, test } from "bun:test";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";

import type { ClipLibrary } from "../src/clips";
import { type DanceFile, danceClip, withDances } from "../src/dance-file";

const THREE = await import("three");

const LEG = 40;

/** Base64 of these as little endian 16 bit numbers. */
function pack(...values: number[]): string {
	const view = new DataView(new ArrayBuffer(values.length * 2));
	for (const [at, value] of values.entries()) {
		view.setInt16(at * 2, value, true);
	}
	return btoa(String.fromCharCode(...new Uint8Array(view.buffer)));
}

/** Hips on two legs, and a left arm that hangs down. */
function body() {
	const top = new THREE.Group();
	const add = (
		name: string,
		parent: InstanceType<typeof THREE.Object3D>,
		place: [number, number, number]
	) => {
		const bone = new THREE.Bone();
		bone.name = name;
		bone.position.set(...place);
		parent.add(bone);
		return bone;
	};
	const hips = add("bip_pelvis", top, [0, LEG, 0]);
	for (const [side, x] of [
		["L", 5],
		["R", -5],
	] as const) {
		const hip = add(`bip_hip_${side}`, hips, [x, 0, 0]);
		const knee = add(`bip_knee_${side}`, hip, [0, -LEG / 2, 0]);
		add(`bip_foot_${side}`, knee, [0, -LEG / 2, 0]);
	}
	const upper = add("bip_upperArm_L", hips, [10, 20, 0]);
	const lower = add("bip_lowerArm_L", upper, [0, -10, 0]);
	add("bip_hand_L", lower, [0, -10, 0]);
	return top;
}

/** Two frames: the arms out to the side, then both feet a tenth of a leg up. */
const DANCE: DanceFile = {
	aims: { bip_lowerArm_L: [1, 0, 0], bip_upperArm_L: [1, 0, 0] },
	clear: pack(0, 1000),
	frames: 2,
	hips: pack(0, 0, 0, 0, 0, 0),
	title: "Hop",
	turns: {
		bip_lowerArm_L: pack(0, 0, 0),
		bip_pelvis: pack(0, 0, 0),
		bip_upperArm_L: pack(0, 0, 0),
	},
};

describe("danceClip", () => {
	test("points the limbs where the dance does and lifts the feet by leg length", () => {
		const dancer = body();
		const clip = danceClip(THREE, "/art/taunts/hop.json", DANCE, dancer);
		const mixer = new THREE.AnimationMixer(dancer);
		mixer.clipAction(clip).play();
		const at = (name: string, time: number) => {
			mixer.setTime(time);
			dancer.updateMatrixWorld(true);
			const place = new THREE.Vector3();
			dancer.getObjectByName(name)?.getWorldPosition(place);
			return place;
		};

		const hand = at("bip_hand_L", 0);
		expect(hand.x).toBeCloseTo(30, 3);
		expect(hand.y).toBeCloseTo(LEG + 20, 3);
		expect(at("bip_foot_L", 0).y).toBeCloseTo(0, 3);
		expect(at("bip_foot_R", 1 / 30).y).toBeCloseTo(LEG / 10, 3);
	});

	test("ends as it began, so it loops without a jump", () => {
		const clip = danceClip(THREE, "/art/taunts/hop.json", DANCE, body());
		expect(clip.duration).toBeCloseTo(2 / 30, 5);
		expect(clip.tracks.length).toBe(4);
		for (const track of clip.tracks) {
			const size = track.getValueSize();
			expect([...track.values.slice(-size)]).toEqual([
				...track.values.slice(0, size),
			]);
		}
	});
});

test("only a dance file is danced, other clips come from the library", async () => {
	const asked: string[] = [];
	const library: ClipLibrary = {
		clip(_cls, name) {
			asked.push(name);
			return Promise.resolve(null);
		},
		list: () => Promise.resolve([]),
	};
	const dances = withDances(THREE, library, () =>
		Promise.resolve({ scene: body() } as unknown as GLTF)
	);
	const real = globalThis.fetch;
	globalThis.fetch = (() =>
		Promise.resolve(Response.json(DANCE))) as unknown as typeof fetch;
	try {
		const danced = await dances.clip("scout", "/art/taunts/hop.json");
		expect(danced?.info).toMatchObject({ loop: true, title: "Hop" });
		expect(await dances.clip("scout", "kazotsky_kick")).toBeNull();
		expect(asked).toEqual(["kazotsky_kick"]);
	} finally {
		globalThis.fetch = real;
	}
});

import { describe, expect, test } from "bun:test";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";

import { clipMoments } from "../src/clip-reach";
import { HELD_MARK } from "../src/dress";
import type { Killstreaked } from "../src/killstreaks";
import type { StageKit } from "../src/kit";
import { buildMerc, type MercAct } from "../src/merc-build";
import type { Stances } from "../src/stance";

const THREE = await import("three");
const { clone } = await import("three/examples/jsm/utils/SkeletonUtils.js");

type Node = InstanceType<typeof THREE.Object3D>;

const kit = { cloneSkinned: clone, THREE } as unknown as StageKit;

/** A mesh skinned to one bone, as a weapon or a body part is. */
function skinnedOn(bone: InstanceType<typeof THREE.Bone>) {
	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute(
		"position",
		new THREE.Float32BufferAttribute([0, 0, 0, 0.1, 0, 0, 0, 0.1, 0], 3)
	);
	geometry.setAttribute(
		"skinIndex",
		new THREE.Uint16BufferAttribute(new Array(12).fill(0), 4)
	);
	geometry.setAttribute(
		"skinWeight",
		new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4)
	);
	const mesh = new THREE.SkinnedMesh(
		geometry,
		new THREE.MeshStandardMaterial()
	);
	mesh.add(bone);
	mesh.bind(new THREE.Skeleton([bone]));
	return mesh;
}

/** A class model: pelvis, a right hand with its weapon_bone, a body mesh,
 * and an idle clip. */
function classModel(): GLTF {
	const scene = new THREE.Group();
	const pelvis = new THREE.Bone();
	pelvis.name = "bip_pelvis";
	const hand = new THREE.Bone();
	hand.name = "bip_hand_R";
	hand.position.set(0.3, 1, 0);
	const weaponBone = new THREE.Bone();
	weaponBone.name = "weapon_bone";
	hand.add(weaponBone);
	pelvis.add(hand);
	const body = skinnedOn(pelvis);
	scene.add(body);
	const idle = new THREE.AnimationClip("idle", 1, [
		new THREE.QuaternionKeyframeTrack(
			"bip_hand_R.quaternion",
			[0, 1],
			[0, 0, 0, 1, 0, 0, 0, 1]
		),
	]);
	return { animations: [idle], scene } as unknown as GLTF;
}

/** Every weapon GLB loads as one mesh skinned to its own weapon_bone. */
const load = () => {
	const bone = new THREE.Bone();
	bone.name = "weapon_bone";
	const scene = new THREE.Group();
	scene.add(skinnedOn(bone));
	return Promise.resolve({ animations: [], scene } as unknown as GLTF);
};

const heldMeshes = (root: Node) => {
	const found: Node[] = [];
	root.traverse((child) => {
		if (child.userData[HELD_MARK]) {
			found.push(child);
		}
	});
	return found;
};

const stances: Stances = {
	primary: { bip_hand_R: [0, 0, 0.2, 0.98] },
};

function build(
	pose: string,
	poses: Stances | null,
	act?: MercAct,
	killstreak?: Killstreaked
) {
	return buildMerc({
		act,
		base: "/a",
		gltf: classModel(),
		items: [
			{
				held: true,
				killstreak,
				model: "weapons/c_models/c_pistol/c_pistol",
			},
		],
		kit,
		load,
		pose,
		reducedMotion: true,
		skin: null,
		stances: poses,
	});
}

describe("buildMerc: the weapon in his hands", () => {
	test("is shown in its own slot's stand pose", async () => {
		const merc = await build("primary", stances);
		const held = heldMeshes(merc.root);
		expect(held).toHaveLength(1);
		expect(held.every((mesh) => mesh.visible)).toBe(true);
	});

	test("is put away when the class has no pose for its slot", async () => {
		const merc = await build("secondary", stances);
		expect(heldMeshes(merc.root).some((mesh) => mesh.visible)).toBe(false);
	});

	test("is put away when the stand poses did not load", async () => {
		const merc = await build("primary", null);
		expect(heldMeshes(merc.root).some((mesh) => mesh.visible)).toBe(false);
	});

	test("comes back when he is posed again in a slot he has a pose for", async () => {
		const merc = await build("secondary", stances);
		merc.pose("primary");
		expect(heldMeshes(merc.root).every((mesh) => mesh.visible)).toBe(true);
	});

	test("stays in his hands for a clip asked for by name", async () => {
		const merc = await build("proud", stances);
		expect(heldMeshes(merc.root).every((mesh) => mesh.visible)).toBe(true);
	});
});

// There are no sheen files here: the weapon stays plain, the rest is as ever.
describe("buildMerc: the killstreak of the weapon in his hands", () => {
	const KILLSTREAK = { killstreaker: 2002, sheen: 7 };

	test("is his while he holds it", async () => {
		const merc = await build("primary", stances, undefined, KILLSTREAK);
		expect(merc.streak).toEqual(KILLSTREAK);
		merc.pose("secondary");
		expect(merc.streak).toBeNull();
		merc.pose("primary");
		expect(merc.streak).toEqual(KILLSTREAK);
	});

	test("is put away with it for a taunt", async () => {
		const act = { armed: false, clip: new THREE.AnimationClip("wave", 1, []) };
		const merc = await build("primary", stances, act, KILLSTREAK);
		expect(merc.streak).toBeNull();
	});

	test("a plain weapon has none", async () => {
		expect((await build("primary", stances)).streak).toBeNull();
	});
});

describe("buildMerc: how far out a clip gets", () => {
	/** Two seconds, two units up in the middle of them. */
	const jump = () =>
		new THREE.AnimationClip("jump", 2, [
			new THREE.VectorKeyframeTrack(
				"bip_pelvis.position",
				[0, 1, 2],
				[0, 0, 0, 0, 2, 0, 0, 0, 0]
			),
		]);
	const heights = (points: readonly (readonly number[])[]) =>
		points.map((point) => point[1] ?? 0);

	test("all of the clip counts, not the moment he starts in", async () => {
		const act = { armed: false, clip: jump() };
		const merc = await build("primary", stances, act);
		// The body is a tenth of a unit tall.
		expect(merc.height).toBeCloseTo(0.1, 5);
		expect(Math.max(...heights(merc.reach()))).toBeCloseTo(2.1, 5);
		expect(Math.min(...heights(merc.reach()))).toBeCloseTo(0, 5);
		// And he is left where he was.
		const hips = merc.root.getObjectByName("bip_pelvis");
		expect(hips?.position.y).toBeCloseTo(0, 5);
	});

	test("a held moment is measured as he holds it", async () => {
		const act = { armed: false, clip: jump(), hold: 0.5 };
		const merc = await build("primary", stances, act);
		expect(Math.max(...heights(merc.reach()))).toBeCloseTo(0.1, 5);
	});

	test("the weapon in his hands counts only while it shows", async () => {
		const top = async (armed: boolean) => {
			const merc = await build("primary", stances, { armed, clip: jump() });
			return Math.max(...heights(merc.reach()));
		};
		expect(await top(true)).toBeGreaterThan((await top(false)) + 0.5);
	});

	test("a stand pose has none", async () => {
		const merc = await build("primary", stances);
		expect(merc.reach()).toEqual([]);
	});

	test("the moments run from one end of the clip to the other", () => {
		const moments = clipMoments(2.5);
		expect(moments[0]).toBe(0);
		expect(moments.at(-1)).toBe(2.5);
		expect(moments.length).toBeGreaterThan(2.5 * 10);
		expect(clipMoments(0).every((moment) => moment === 0)).toBe(true);
	});
});

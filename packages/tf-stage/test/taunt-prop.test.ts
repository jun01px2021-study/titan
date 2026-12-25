import { describe, expect, test } from "bun:test";
import type { GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";

import type { StageKit } from "../src/kit";
import { buildMerc, type MercAct } from "../src/merc-build";
import { PROP_MARK, readyProp } from "../src/taunt-prop";

const THREE = await import("three");
const { clone } = await import("three/examples/jsm/utils/SkeletonUtils.js");

type Bone = InstanceType<typeof THREE.Bone>;
type Mesh = InstanceType<typeof THREE.Mesh>;

const kit = { cloneSkinned: clone, THREE } as unknown as StageKit;

function bone(name: string): Bone {
	const made = new THREE.Bone();
	made.name = name;
	return made;
}

/** A small triangle, a tenth of a metre tall, skinned to one bone. */
function skinnedOn(holder: Bone) {
	const geometry = new THREE.BufferGeometry();
	const floats = (values: number[], size: number) =>
		new THREE.Float32BufferAttribute(values, size);
	geometry.setAttribute("position", floats([0, 0, 0, 0.1, 0, 0, 0, 0.1, 0], 3));
	geometry.setAttribute(
		"skinIndex",
		new THREE.Uint16BufferAttribute(new Array(12).fill(0), 4)
	);
	geometry.setAttribute(
		"skinWeight",
		floats([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4)
	);
	const mesh = new THREE.SkinnedMesh(
		geometry,
		new THREE.MeshStandardMaterial()
	);
	mesh.add(holder);
	mesh.bind(new THREE.Skeleton([holder]));
	return mesh;
}

/** A class with a bone for props, his hips half a metre up: he sits. */
function classModel(): GLTF {
	const pelvis = bone("bip_pelvis");
	const body = skinnedOn(pelvis);
	pelvis.position.y = 0.5;
	const scene = new THREE.Group();
	scene.add(body, bone("prop_bone"));
	return { animations: [], scene } as unknown as GLTF;
}

/** A prop's file: on the class's bone, or with a scene of its own. */
function propModel({ own = false, swap = 0 } = {}): GLTF {
	const scene = new THREE.Group();
	scene.add(skinnedOn(bone(own ? "own_car" : "prop_bone")));
	const moves = new THREE.AnimationClip("taunt", 2, [
		new THREE.VectorKeyframeTrack(
			"own_car.position",
			[0, 2],
			[0, 0, 0, 0, 2, 0]
		),
	]);
	return {
		animations: own ? [moves] : [],
		parser: { json: { extras: { swap } } },
		scene,
	} as unknown as GLTF;
}

/** Two seconds in which the prop's bone goes to these heights. */
const clip = (...heights: [number, number]) =>
	new THREE.AnimationClip("coffee", 2, [
		new THREE.VectorKeyframeTrack(
			"prop_bone.position",
			[0, 2],
			heights.flatMap((height) => [0, height, 0])
		),
	]);

const build = (model: GLTF, act?: MercAct) =>
	buildMerc({
		act,
		base: "/a",
		gltf: classModel(),
		items: [{ model: "taunts/1113/soldier", prop: true }],
		kit,
		load: () => Promise.resolve(model),
		pose: "primary",
		reducedMotion: true,
		skin: null,
		stances: { primary: {} },
	});

function meshes(root: InstanceType<typeof THREE.Object3D>) {
	const all: Mesh[] = [];
	root.traverse((child) => {
		if (child instanceof THREE.Mesh) {
			all.push(child);
		}
	});
	return {
		body: all.filter((mesh) => !mesh.userData[PROP_MARK]),
		prop: all.filter((mesh) => mesh.userData[PROP_MARK]),
	};
}

describe("the prop of a taunt", () => {
	test("is there only while he plays the taunt", async () => {
		const merc = await build(propModel(), { armed: false, clip: clip(0, 1) });
		const { prop } = meshes(merc.root);
		expect(prop).toHaveLength(1);
		expect(merc.prop).toBe(true);
		expect(prop.every((mesh) => mesh.visible)).toBe(true);
		merc.pose("primary");
		expect(merc.prop).toBe(false);
		expect(prop.some((mesh) => mesh.visible)).toBe(false);
	});

	test("keeps him where the game has him, over the floor", async () => {
		const act = { armed: false, clip: clip(0, 1) };
		const merc = await build(propModel(), act);
		expect(merc.root.position.y).toBeCloseTo(0, 5);
		merc.pose("primary");
		expect(merc.root.position.y).toBeCloseTo(-0.5, 5);
	});

	test("counts for the camera, but not where it is hidden", async () => {
		const top = async (...heights: [number, number]) => {
			const act = { armed: false, clip: clip(...heights) };
			const merc = await build(propModel(), act);
			return Math.max(...merc.reach().map((point) => point[1]));
		};
		expect(await top(0, 2)).toBeCloseTo(2.1, 5);
		expect(await top(900, 900)).toBeCloseTo(0.6, 5);
	});

	test("with a scene of its own moves beside him", async () => {
		const act = { armed: false, clip: clip(0, 0) };
		const merc = await build(propModel({ own: true }), act);
		merc.seek(1);
		expect(merc.root.getObjectByName("own_car")?.position.y).toBeCloseTo(1, 5);
	});

	test("that he takes the place of is alone until then", async () => {
		const act = { armed: false, clip: clip(0, 0) };
		const merc = await build(propModel({ swap: 1 }), act);
		const seen = () => {
			const { body, prop } = meshes(merc.root);
			const camera = new THREE.PerspectiveCamera();
			const drawn = (mesh?: Mesh) => mesh?.layers.test(camera.layers);
			return { him: drawn(body[0]), prop: drawn(prop[0]) };
		};
		expect(seen()).toEqual({ him: false, prop: true });
		merc.seek(1.5);
		expect(seen()).toEqual({ him: true, prop: false });
		merc.pose("primary");
		expect(seen().him).toBe(true);
	});
});

describe("readyProp", () => {
	/** A file with RED's material on the mesh and BLU's beside it. */
	function teamModel() {
		const model = propModel();
		const blu = new THREE.MeshStandardMaterial({ name: "blu" });
		for (const mesh of meshes(model.scene).body) {
			mesh.geometry.userData.skinref = 0;
		}
		Object.assign(model.parser, {
			getDependency: (_type: string, index: number) =>
				Promise.resolve(index === 1 ? blu : null),
			json: { extras: { skins: [[0], [1]] } },
		});
		return { blu, model };
	}

	test("puts it in the team's colours", async () => {
		const { blu, model } = teamModel();
		await readyProp(THREE, model, "blu");
		expect(meshes(model.scene).prop[0]?.material).toBe(blu);
	});

	test("RED keeps the file's own, cut off at the floor like BLU", async () => {
		const { blu, model } = teamModel();
		await readyProp(THREE, model, "red");
		const material = meshes(model.scene).prop[0]?.material as InstanceType<
			typeof THREE.Material
		>;
		expect(material).not.toBe(blu);
		expect(material.clippingPlanes).toHaveLength(1);
	});
});

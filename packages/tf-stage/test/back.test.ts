import { describe, expect, test } from "bun:test";

import { BACK_MARK, type BackItem, backPaintAt, wearBack } from "../src/back";

const THREE = await import("three");

type Node = InstanceType<typeof THREE.Object3D>;

/** A lantern: one mesh a metre up, and a second mouth the game hides. */
function lantern() {
	const scene = new THREE.Group();
	const add = (name: string, choice?: number) => {
		const mesh = new THREE.Mesh(
			new THREE.BufferGeometry(),
			new THREE.MeshStandardMaterial({ color: 0xff_ff_ff })
		);
		mesh.name = name;
		if (choice !== undefined) {
			mesh.userData.choice = choice;
		}
		scene.add(mesh);
	};
	add("body");
	add("mouth0", 0);
	add("mouth1", 1);
	return scene;
}

/** A class model with the "flag" two units behind its spine. */
function merc(attached = true) {
	const root = new THREE.Group();
	const spine = new THREE.Bone();
	spine.name = "bip_spine_2";
	root.add(spine);
	if (attached) {
		root.userData.attachments = [
			{
				bone: "bip_spine_2",
				local: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 2],
				name: "flag",
			},
		];
	}
	return { root, spine };
}

const ITEM: BackItem = {
	angles: [0, 0],
	position: [1, 2, 3],
	scale: 0.5,
	url: "/lantern.glb",
};

const wear = (root: Node, item: Partial<BackItem> = {}, scene = lantern()) =>
	wearBack(THREE, () => Promise.resolve({ scene }), root, {
		...ITEM,
		...item,
	});

const worn = (root: Node) => {
	const found: Node[] = [];
	root.traverse((part) => {
		if (part.userData[BACK_MARK]) {
			found.push(part);
		}
	});
	return found;
};

describe("a thing on the merc's back", () => {
	test("hangs on the flag attachment, at its place and size", async () => {
		const { root, spine } = merc();
		const scene = lantern();
		expect(await wear(root, {}, scene)).not.toBeNull();
		expect(scene.parent?.parent).toBe(spine);
		root.updateMatrixWorld(true);
		const at = scene.getWorldPosition(new THREE.Vector3());
		expect(at.toArray()).toEqual([1, 2, 5]);
		// The model is in metres, its place in game units.
		expect(scene.scale.x).toBeCloseTo(0.5 / 0.0254);
	});

	test("moves with the bone", async () => {
		const { root, spine } = merc();
		const scene = lantern();
		await wear(root, {}, scene);
		spine.position.set(10, 0, 0);
		root.updateMatrixWorld(true);
		expect(scene.getWorldPosition(new THREE.Vector3()).x).toBeCloseTo(11);
	});

	test("turns as the game does: its own turn, then pitch, then yaw", async () => {
		const front = async (item: Partial<BackItem>) => {
			const { root } = merc();
			const scene = lantern();
			await wear(root, item, scene);
			const way = new THREE.Vector3(1, 0, 0).applyQuaternion(scene.quaternion);
			return way.toArray().map((n) => Math.round(n) + 0);
		};
		expect(await front({ angles: [0, 90] })).toEqual([0, 1, 0]);
		// A pitch of -90 looks up.
		expect(await front({ angles: [-90, 90] })).toEqual([0, 0, 1]);
		expect(await front({ turn: [0.5, 0.5, 0.5, 0.5] })).toEqual([0, 1, 0]);
	});

	test("shows the first choice of each body group", async () => {
		const { root } = merc();
		await wear(root);
		expect(worn(root).map(({ name }) => name)).toEqual(["body", "mouth0"]);
	});

	test("takes a paint, and runs through more than one colour", async () => {
		const { root } = merc();
		const paint = { colors: [0xff_00_00, 0x00_00_ff], seconds: 2 };
		const back = await wear(root, { paint });
		const color = () => {
			const [mesh] = worn(root) as InstanceType<typeof THREE.Mesh>[];
			const material = mesh?.material as InstanceType<
				typeof THREE.MeshStandardMaterial
			>;
			return material.color.getHex();
		};
		expect(color()).toBe(0xff_00_00);
		back?.shine(1);
		expect(color()).toBe(0x00_00_ff);
	});

	test("comes off again", async () => {
		const { root, spine } = merc();
		(await wear(root))?.takeOff();
		expect(worn(root)).toEqual([]);
		expect(spine.children).toEqual([]);
	});

	test("is left off without a place for it, or when it does not load", async () => {
		expect(await wear(merc(false).root)).toBeNull();
		const { root } = merc();
		const lost = () => Promise.reject(new Error("404"));
		expect(await wearBack(THREE, lost, root, ITEM)).toBeNull();
		expect(root.children).toHaveLength(1);
	});
});

describe("backPaintAt", () => {
	const hex = (colors: number[], seconds: number, at: number) =>
		backPaintAt(THREE, { colors, seconds }, at).getHex();

	test("one colour stays", () => {
		expect(hex([0x12_34_56], 0, 7)).toBe(0x12_34_56);
	});

	test("two run into each other and back", () => {
		const both = [0x00_00_00, 0xfe_fe_fe];
		expect(hex(both, 4, 0)).toBe(0x00_00_00);
		expect(hex(both, 4, 1)).toBe(0x7f_7f_7f);
		expect(hex(both, 4, 2)).toBe(0xfe_fe_fe);
		expect(hex(both, 4, 3)).toBe(0x7f_7f_7f);
		expect(hex(both, 4, 4)).toBe(0x00_00_00);
	});
});

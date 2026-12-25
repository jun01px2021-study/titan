import { describe, expect, test } from "bun:test";
import type { Object3D, Texture } from "three";

import { createWarmUp } from "../src/warm-up";

const THREE = await import("three");

const meshWith = (map: Texture) =>
	new THREE.Mesh(
		new THREE.BufferGeometry(),
		new THREE.MeshBasicMaterial({ map })
	);

function setUp() {
	const compiled: Object3D[] = [];
	const sent: Texture[] = [];
	const warmUp = createWarmUp(
		THREE,
		{
			compile: (root) => {
				compiled.push(root);
				return new Set();
			},
			initTexture: (texture) => {
				sent.push(texture);
			},
		},
		new THREE.Scene(),
		new THREE.PerspectiveCamera()
	);
	return { compiled, sent, warmUp };
}

describe("createWarmUp", () => {
	test("sends the textures of a hidden thing, each once", async () => {
		const { compiled, sent, warmUp } = setUp();
		const [first, second] = [new THREE.Texture(), new THREE.Texture()];
		const root = new THREE.Group();
		const hidden = meshWith(first);
		hidden.visible = false;
		root.add(hidden, meshWith(first));
		await warmUp.warm(root);
		expect(sent).toEqual([first]);
		root.add(meshWith(second));
		await warmUp.warm(root);
		expect(sent).toEqual([first, second]);
		expect(compiled).toEqual([root, root]);
	});

	test("sends all of them behind a loading bar too", async () => {
		const { sent, warmUp } = setUp();
		const textures = [new THREE.Texture(), new THREE.Texture()];
		const root = new THREE.Group();
		root.add(...textures.map(meshWith));
		await warmUp.warm(root, true);
		expect(sent).toEqual(textures);
	});

	test("does nothing once its scene is gone", async () => {
		const { compiled, sent, warmUp } = setUp();
		warmUp.dispose();
		await warmUp.warm(meshWith(new THREE.Texture()));
		expect(compiled).toEqual([]);
		expect(sent).toEqual([]);
	});
});

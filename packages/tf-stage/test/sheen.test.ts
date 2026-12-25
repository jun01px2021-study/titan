import { afterEach, beforeEach, describe, expect, test } from "bun:test";

import {
	type SheenCoat,
	STILL_PICTURE,
	sheenFor,
	sheenOf,
	sheenPicture,
	sheenShader,
} from "../src/sheen";
import { withCanvas, withSheen } from "./sheen-files";

const THREE = await import("three");

const HOT_ROD = 7;
const FILES = "/assets/tf2/fx-all/fx/tex/";

let canvas: ReturnType<typeof withCanvas>;
beforeEach(() => {
	canvas = withCanvas();
});
afterEach(() => canvas.restore());

/** A weapon of one mesh, ten units long and four high as the game has it. */
function weapon(material = new THREE.MeshStandardMaterial()) {
	const geometry = new THREE.BufferGeometry();
	geometry.setAttribute(
		"position",
		new THREE.Float32BufferAttribute([0, 0, 0, 0, 10, 0, 0, 0, -4], 3)
	);
	const root = new THREE.Group();
	root.add(new THREE.Mesh(geometry, material));
	return { geometry, material, root };
}

const coated = async (...of: Parameters<typeof sheenFor>) =>
	(await sheenFor(...of)) as SheenCoat;

describe("a weapon's sheen", () => {
	test("loads the game's two pictures and cuts the cube into its faces", async () => {
		const { asked, three } = withSheen();
		expect(await sheenFor(three, { sheen: HOT_ROD }, "red")).not.toBeNull();
		expect(asked.sort()).toEqual([
			`${FILES}cubemaps__cubemap_sheen001.png`,
			`${FILES}effects__animatedsheen__animatedsheen0.png`,
		]);
		expect(canvas.cuts).toEqual([0, 4, 8, 12, 16, 20]);
		await sheenFor(three, { sheen: 1 }, "blu");
		expect(asked).toHaveLength(2);
	});

	test("lies along the weapon's length, top edge up", async () => {
		const coat = await coated(withSheen().three, { sheen: HOT_ROD }, "red");
		const { geometry, material, root } = weapon();
		expect(sheenOf(material)).toBeUndefined();
		coat.lay(root);
		expect(sheenOf(material)).toBeDefined();
		const { array } = geometry.getAttribute("sheenUv");
		expect(Array.from(array)).toEqual([0, 1, 1, 1, 0, 0]);
	});

	test("stands still where it shows until it is moved on", async () => {
		const coat = await coated(withSheen().three, { sheen: HOT_ROD }, "red");
		const { material, root } = weapon();
		coat.lay(root);
		expect(sheenOf(material)?.picture.value).toBe(STILL_PICTURE);
		coat.step(1);
		expect(sheenOf(material)?.picture.value).toBe(25);
		coat.step(null);
		expect(sheenOf(material)?.picture.value).toBe(STILL_PICTURE);
	});

	test("has its own colour, brighter on an Australium", async () => {
		const { three } = withSheen();
		const red = async (australium?: true) => {
			const { material, root } = weapon();
			(await coated(three, { australium, sheen: HOT_ROD }, "red")).lay(root);
			return sheenOf(material)?.tint.x ?? 0;
		};
		expect(await red()).toBeCloseTo(1, 5);
		expect(await red(true)).toBeCloseTo(1.8, 5);
	});

	test("goes into the shader after what was there before it", async () => {
		const coat = await coated(withSheen().three, { sheen: HOT_ROD }, "red");
		const { material, root } = weapon();
		const plain = material.customProgramCacheKey();
		const order: string[] = [];
		material.onBeforeCompile = () => order.push("paint");
		coat.lay(root);
		expect(material.customProgramCacheKey()).not.toBe(plain);
		const shader = shaderOf();
		material.onBeforeCompile(shader, {} as never);
		expect(order).toEqual(["paint"]);
		expect(shader.uniforms.sheenPicture?.value).toBe(STILL_PICTURE);
	});

	test("without the files, or for no sheen of the game's, there is none", async () => {
		const missing = withSheen(true);
		expect(await sheenFor(missing.three, { sheen: 7 }, "red")).toBeNull();
		const { asked, three } = withSheen();
		expect(await sheenFor(three, { sheen: 99 }, "red")).toBeNull();
		expect(asked).toEqual([]);
	});
});

/** The parts of three's own shader the sheen goes in at. */
function shaderOf() {
	return {
		fragmentShader: "void main() {\n#include <opaque_fragment>\n}",
		uniforms: {},
		vertexShader: "void main() {\n#include <uv_vertex>\n}",
	} as unknown as Parameters<typeof sheenShader>[0];
}

test("the sheen goes in before the light leaves the shader", () => {
	const shader = shaderOf();
	const picture = { value: 3 };
	sheenShader(shader, {
		cube: new THREE.CubeTexture(),
		picture,
		pictures: new THREE.Texture(),
		tint: new THREE.Vector3(1, 0, 0),
	});
	// The one number every part of the weapon reads, not a copy of it.
	expect(shader.uniforms.sheenPicture).toBe(picture);
	expect(shader.vertexShader).toContain("vSheenUv = sheenUv;");
	const at = shader.fragmentShader.indexOf("outgoingLight = mix(");
	expect(at).toBeGreaterThan(0);
	expect(at).toBeLessThan(
		shader.fragmentShader.indexOf("#include <opaque_fragment>")
	);
});

test("the band runs at the game's 25 pictures a second, 60 of them", () => {
	expect(sheenPicture(0)).toBe(0);
	expect(sheenPicture(1)).toBe(25);
	expect(sheenPicture(2.5)).toBe(2);
	expect(sheenPicture(-1)).toBe(0);
});

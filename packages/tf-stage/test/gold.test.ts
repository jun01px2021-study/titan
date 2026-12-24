import { afterEach, describe, expect, test } from "bun:test";

import { GOLD_SHINE, goldFor, goldShader, shineOf } from "../src/gold";

const THREE = await import("three");

const PAN = "models/weapons/c_items/c_frying_pan";

const realFetch = globalThis.fetch;
afterEach(() => {
	globalThis.fetch = realFetch;
});

/** Serves `<base>/skins/gold.json` as `body`, or a 404 for null. */
function serveGold(base: string, body: unknown) {
	const answer = (url: string) => {
		const found = body !== null && url === `${base}/skins/gold.json`;
		return Promise.resolve(
			found ? Response.json(body) : new Response("", { status: 404 })
		);
	};
	globalThis.fetch = answer as typeof fetch;
}

const INDEX = { materials: { [PAN]: { map: `${PAN}_gold` } }, version: 1 };

/** three with a picture loader that needs no browser, and what it loaded. */
function withPictures(fail = false) {
	const asked: string[] = [];
	class TextureLoader {
		loadAsync(url: string) {
			asked.push(url);
			return fail
				? Promise.reject(new Error("404"))
				: Promise.resolve(new THREE.Texture());
		}
	}
	return {
		asked,
		three: { ...THREE, TextureLoader } as unknown as typeof THREE,
	};
}

/** An item of one mesh, its material named as the converter names it. */
function item(name: string) {
	const material = new THREE.MeshStandardMaterial({ name, transparent: true });
	const root = new THREE.Group();
	root.add(new THREE.Mesh(new THREE.BufferGeometry(), material));
	return { material, root };
}

describe("gold weapons", () => {
	test("a weapon with a gold skin takes its texture and the reflection", async () => {
		serveGold("/gold-a", INDEX);
		const { asked, three } = withPictures();
		const { material, root } = item(PAN);
		const gild = await goldFor(three, "/gold-a", root);
		expect(shineOf(material)).toBeUndefined();
		gild?.();
		expect(asked.sort()).toEqual([
			`/gold-a/skins/${GOLD_SHINE}.webp`,
			`/gold-a/skins/${PAN}_gold.webp`,
		]);
		expect(shineOf(material)).toBeDefined();
		expect(material.map).not.toBeNull();
		expect(material.transparent).toBe(false);
	});

	test("anything else stays as it is", async () => {
		serveGold("/gold-b", INDEX);
		const { asked, three } = withPictures();
		const { root } = item("models/weapons/c_items/c_bat");
		expect(await goldFor(three, "/gold-b", root)).toBeNull();
		expect(asked).toEqual([]);
	});

	test("without the gold files a weapon stays plain", async () => {
		const { three } = withPictures(true);
		serveGold("/gold-c", null);
		expect(await goldFor(three, "/gold-c", item(PAN).root)).toBeNull();
		serveGold("/gold-d", INDEX);
		expect(await goldFor(three, "/gold-d", item(PAN).root)).toBeNull();
	});

	test("the reflection goes in before the light leaves the shader", () => {
		const shine = new THREE.Texture();
		const shader = {
			fragmentShader: "void main() {\n#include <opaque_fragment>\n}",
			uniforms: {},
		} as unknown as Parameters<typeof goldShader>[0];
		goldShader(shader, shine);
		expect(shader.uniforms.goldShine?.value).toBe(shine);
		const at = shader.fragmentShader.indexOf("texture2D( goldShine");
		expect(at).toBeGreaterThan(0);
		expect(at).toBeLessThan(
			shader.fragmentShader.indexOf("#include <opaque_fragment>")
		);
	});
});

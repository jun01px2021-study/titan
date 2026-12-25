// A killstreaker in the eyes of the stage's merc (#2010): it leaves him as he
// is when his model has no eye points, or its file does not load.
import { afterEach, describe, expect, test } from "bun:test";
import type { EffectStand } from "@hype/tf-stage";
import { Bone, Group, Scene } from "three";

import { playMercEffect } from "./merc-effect";
import { loadMercEffect } from "./merc-effect-load";

const FIRE_HORNS = 22_002;

const realFetch = globalThis.fetch;
afterEach(() => {
	globalThis.fetch = realFetch;
});

/** Counts what is asked for; every file is missing. */
function noFiles() {
	const asked: string[] = [];
	const answer = (url: string) => {
		asked.push(url);
		return Promise.resolve(new Response("", { status: 404 }));
	};
	globalThis.fetch = answer as unknown as typeof fetch;
	return asked;
}

const eyeAt = (name: string) => ({
	bone: "bip_head",
	local: [1, 0, 0, 1, 0, 1, 0, 2, 0, 0, 1, 3],
	name,
});

function stand(attachments?: object[]) {
	const root = new Group();
	const head = new Bone();
	head.name = "bip_head";
	root.add(head);
	root.userData.attachments = attachments;
	const on: EffectStand = {
		changed: () => undefined,
		eyes: { colour: [1, 0, 0], points: ["eyeglow_L", "eyeglow_R"] },
		head: false,
		root,
		scale: 1,
		scene: new Scene(),
		still: true,
	};
	return { head, on };
}

describe("a killstreaker on the merc", () => {
	test("a model with no eye points shows none and asks for nothing", async () => {
		const asked = noFiles();
		const { on } = stand([eyeAt("head")]);
		expect(await loadMercEffect(FIRE_HORNS, "eyes", on)).toBeNull();
		expect(await loadMercEffect(FIRE_HORNS, "eyes", stand().on)).toBeNull();
		expect(asked).toEqual([]);
	});

	test("a missing file leaves the merc as he was", async () => {
		const asked = noFiles();
		const { head, on } = stand([eyeAt("eyeglow_L"), eyeAt("eyeglow_R")]);
		expect(await loadMercEffect(FIRE_HORNS, "eyes", on)).toBeNull();
		expect(asked[0]).toEndWith(`fx/${FIRE_HORNS}.json`);
		expect(head.children).toEqual([]);
		expect(on.scene.children).toEqual([]);
	});

	test("the stage hears that there is nothing to draw", async () => {
		noFiles();
		const { on } = stand([eyeAt("eyeglow_L")]);
		const playing = playMercEffect(FIRE_HORNS, on);
		await playing?.ready;
		expect(playing?.loaded?.()).toBe(false);
	});
});

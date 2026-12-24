/// <reference types="bun" />
// The color sets offered for a scene (#1783).
import { describe, expect, test } from "bun:test";
import { READY_SCENES } from "@hype/contracts/theme-look";
import { readablePalette } from "@hype/contracts/theme-readable";
import { DRAWN_SCENES } from "@hype/contracts/theme-scenes";

import { SITE_COLORS } from "./design-model";
import {
	colorSets,
	huesOf,
	huesOfColors,
	sceneHues,
	scenePicture,
} from "./scene-colors";

describe("the hues of a picture", () => {
	test("the two strongest, far enough apart", () => {
		const [one, two] = huesOfColors(["#d02010", "#d02818", "#1040c0"]);
		expect(one.hue).toBeLessThan(30);
		expect(two.hue).toBeGreaterThan(200);
		expect(two.hue).toBeLessThan(250);
	});
	test("a picture of one color still gets a second", () => {
		const [one, two] = huesOfColors(["#d02010"]);
		expect(two.hue).not.toBe(one.hue);
	});
	test("a grey picture and an empty one get the site's blue", () => {
		expect(huesOfColors(["#808080"])[0].hue).toBe(200);
		expect(huesOf([])[0].hue).toBe(200);
	});
});

test("four sets, and every one can be read", () => {
	for (let hue = 0; hue < 360; hue += 15) {
		const sets = colorSets([
			{ hue, strength: 1 },
			{ hue: (hue + 150) % 360, strength: 1 },
		]);
		expect(new Set(sets.map(({ name }) => name)).size).toBe(4);
		for (const { day, night } of sets) {
			expect(readablePalette(day, "day").fixed).toEqual([]);
			expect(readablePalette(night, "night").fixed).toEqual([]);
		}
	}
});

test("a blend is read from its own colors, not from a picture", async () => {
	const blend = {
		angle: 160,
		day: { from: "#c01010", to: "#d02020" },
		kind: "blend" as const,
		night: { from: "#400808", to: "#601010" },
	};
	expect(scenePicture(blend)).toBeNull();
	const [one] = await sceneHues(blend, SITE_COLORS);
	expect(one.hue).toBeLessThan(30);
});

test("every ready-made scene has a picture to read", () => {
	for (const { id } of READY_SCENES) {
		expect(scenePicture({ id, kind: "ready" })).toContain(id);
	}
	for (const { id } of DRAWN_SCENES) {
		expect(scenePicture({ id, kind: "drawn" })).toContain(`/${id}/`);
	}
});

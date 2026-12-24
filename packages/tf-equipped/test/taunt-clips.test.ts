import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { TAUNT_CLIPS, tauntClip, tauntClipsFor } from "../src/taunt-clips";

/** A line of the list: an optional class, the clip and its category. */
const LINE = /^(?:\w+:\s+)?(\w+)\s+(?:taunt|partner)\s/;

/** Every taunt clip anims.py extracts, by name. */
const extracted = new Set(
	readFileSync(
		join(import.meta.dir, "../../../tools/tf-assets/lists/anims.txt"),
		"utf8"
	)
		.split("\n")
		.flatMap((line) => LINE.exec(line)?.[1] ?? [])
);

const has = (...names: string[]) => names.map((name) => ({ name }));

describe("tauntClip", () => {
	test("every clip in the table is one the tool extracts", () => {
		const unknown = Object.values(TAUNT_CLIPS)
			.flat()
			.filter((clip) => !extracted.has(clip));
		expect(extracted.size).toBeGreaterThan(100);
		expect(unknown).toEqual([]);
	});

	test("no two taunts share a clip but the Heavy's two tables", () => {
		const { 1175: boilingPoint, ...others } = TAUNT_CLIPS;
		const clips = Object.values(others).flat();
		expect(new Set(clips).size).toBe(clips.length);
		// items_game.txt gives both items the same two scenes and another prop.
		expect(boilingPoint).toEqual(TAUNT_CLIPS[1174]);
	});

	test("the Demoman's two drinks, as items_game.txt names their scenes", () => {
		const both = has("nuke", "woohoo");
		expect(tauntClip(1114, both)).toBe("nuke");
		expect(tauntClip(1120, both)).toBe("woohoo");
	});

	test("The Scooty Scoot plays its own ride and no other taunt", () => {
		expect(tauntClip(1197, has("come_and_get_me"))).toBeUndefined();
		expect(tauntClip(1197, has("scooty_scoot"))).toBe("scooty_scoot");
	});

	test("the first clip the class has", () => {
		expect(tauntClip(167, has("high_five", "high_five_wait"))).toBe(
			"high_five_wait"
		);
		expect(tauntClip(167, has("high_five"))).toBe("high_five");
	});

	test("none for a class without it, or a taunt not in the table", () => {
		expect(tauntClip(1118, has("kazotsky_kick"))).toBeUndefined();
		expect(tauntClip(1, has("conga"))).toBeUndefined();
	});

	test("the all-class taunts of #1941, once a class has the clip", () => {
		const rows = [
			[1015, "brutal_legend"],
			[1172, "victory_lap"],
			[1183, "yeti_smash"],
			[31_412, "cheers"],
			[31_521, "flag"],
			[31_660, "easy_breeze"],
		] as const;
		for (const [defindex, clip] of rows) {
			expect(tauntClip(defindex, has("conga"))).toBeUndefined();
			expect(tauntClip(defindex, has("conga", clip))).toBe(clip);
		}
	});

	test("the partner of a one-class taunt does not start it", () => {
		expect(tauntClipsFor(31_519, "heavy")).toEqual([
			"bear_hug_wait",
			"bear_hug",
		]);
		expect(tauntClipsFor(31_519, "scout")).toEqual([]);
		expect(tauntClipsFor(1118, "scout")).toEqual(["conga"]);
		expect(tauntClipsFor(1, "scout")).toEqual([]);
	});
});

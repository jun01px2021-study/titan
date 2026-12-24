import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { TAUNT_CLIPS, tauntClip } from "../src/taunt-clips";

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

	test("no two taunts share a clip", () => {
		const clips = Object.values(TAUNT_CLIPS).flat();
		expect(new Set(clips).size).toBe(clips.length);
	});

	test("the first clip the class has", () => {
		expect(tauntClip(167, has("high_five", "high_five_wait"))).toBe(
			"high_five_wait"
		);
		expect(tauntClip(167, has("high_five"))).toBe("high_five");
	});

	test("none for a class without it, or a taunt not in the table", () => {
		expect(tauntClip(1118, has("kazotsky_kick"))).toBeUndefined();
		expect(tauntClip(1172, has("conga"))).toBeUndefined();
	});
});

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
	OVERHEAD_ICON,
	overheadIconSides,
	overheadIconUp,
} from "./overhead-icon";

const RULES = readFileSync(
	join(
		import.meta.dir,
		"../../../../../../game/tf/addons/sourcemod/scripting/include/titan/overhead.inc"
	),
	"utf8"
);
const NUMBER = /^#define (TITAN_OVERHEAD_\w+) ([\d.]+)/gm;
const game = new Map(
	[...RULES.matchAll(NUMBER)].map(([, name, value]) => [name, Number(value)])
);

describe("an emote over the head", () => {
	test("has the game's numbers", () => {
		expect(game.get("TITAN_OVERHEAD_STAND_HULL")).toBe(OVERHEAD_ICON.standHull);
		expect(game.get("TITAN_OVERHEAD_GAP")).toBe(OVERHEAD_ICON.gap);
		expect(game.get("TITAN_OVERHEAD_ICON_SIZE")).toBe(OVERHEAD_ICON.size);
	});

	test("stands just over the head", () => {
		expect(overheadIconUp()).toBe(102);
	});

	test("is as large whatever the size of its picture", () => {
		expect(overheadIconSides(128, 128)).toEqual([32, 32]);
		expect(overheadIconSides(112, 112)).toEqual([32, 32]);
		expect(overheadIconSides(200, 200)).toEqual([32, 32]);
		expect(overheadIconSides(256, 128)).toEqual([64, 32]);
		expect(overheadIconSides(0, 0)).toEqual([0, 0]);
	});
});

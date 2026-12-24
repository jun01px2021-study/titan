/// <reference types="bun" />
// The lost trails of the /plus preview.
import { describe, expect, test } from "bun:test";

import { FEET } from "@/components/worn-look/look";

import { LOST_POINTS, lostEffects } from "./plus-lost";

describe("lost trails", () => {
	test("has the plugin's seven points, the special one at the feet", () => {
		expect(LOST_POINTS.length).toBe(7);
		expect(LOST_POINTS.at(-1)?.attachment).toBe(FEET);
	});

	test("the special effect stands at the feet and plays on", () => {
		const effects = lostEffects({ foot_L: 13, [FEET]: 3017 });
		expect(effects.map(({ attachment, id }) => [attachment, id])).toEqual([
			["foot_L", 13],
			[FEET, 3017],
		]);
		expect(effects[1]?.once).toBeUndefined();
	});
});

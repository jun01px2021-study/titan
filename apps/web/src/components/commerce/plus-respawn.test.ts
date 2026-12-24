/// <reference types="bun" />
// The respawn effects of the /plus preview.
import { describe, expect, test } from "bun:test";

import { FEET } from "@/components/worn-look/look";

import {
	RESPAWN_SECONDS,
	RESPAWN_START,
	RESPAWN_TOTAL,
	respawnEffects,
} from "./plus-respawn";
import { RESPAWN_EFFECTS } from "./plus-respawn-effects";

describe("respawn effects", () => {
	test("each effect is listed once, by a name of its own", () => {
		const ids = RESPAWN_EFFECTS.map(([id]) => id);
		const names = RESPAWN_EFFECTS.map(([, name]) => name);
		expect(new Set(ids).size).toBe(ids.length);
		expect(new Set(names).size).toBe(names.length);
		expect(ids.length).toBeLessThan(RESPAWN_TOTAL);
	});

	test("the one it starts with is in the list", () => {
		expect(RESPAWN_EFFECTS.map(([id]) => id)).toContain(RESPAWN_START.effect);
	});

	test("plays once at the feet, and again with the next play", () => {
		const [first] = respawnEffects(RESPAWN_START);
		expect(first).toMatchObject({
			attachment: FEET,
			id: RESPAWN_START.effect,
			once: { play: 0, seconds: RESPAWN_SECONDS },
		});
		const [again] = respawnEffects({ ...RESPAWN_START, play: 1 });
		expect(again).not.toEqual(first);
	});
});

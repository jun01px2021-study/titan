import { describe, expect, test } from "bun:test";

import type { LoadedAct } from "../src/act-clip";
import { actOf } from "../src/merc-act";

const { AnimationClip } = await import("three");

const loaded = (name: string, armed = false): LoadedAct => ({
	armed,
	clip: new AnimationClip(name, 2, []),
});

describe("actOf", () => {
	test("a class without the clip stands in his pose", () => {
		expect(actOf({ clip: "conga" }, null, false)).toBeNull();
		expect(actOf(undefined, null, false)).toBeNull();
	});

	test("a taunt item's hands are empty, also for a clip without a rule", () => {
		const clip = loaded("stand_melee", true);
		const plain = actOf({ clip: "stand_melee" }, clip, false);
		const taunt = { clip: "stand_melee", taunt: true };
		expect(plain?.armed).toBe(true);
		expect(actOf(taunt, clip, false)?.armed).toBe(false);
	});

	test("a taunt plays, and holds a moment of it on a still stage", () => {
		const clip = loaded("conga");
		const taunt = { clip: "conga", taunt: true };
		expect(actOf(taunt, clip, false)?.hold).toBeUndefined();
		const held = actOf(taunt, clip, true)?.hold ?? 0;
		expect(held).toBeGreaterThan(0);
		expect(held).toBeLessThan(1);
		// Asked for a moment, he holds that one.
		expect(actOf({ ...taunt, hold: 0.9 }, clip, true)?.hold).toBe(0.9);
		// Every other clip starts where it did.
		expect(actOf({ clip: "conga" }, clip, true)?.hold).toBeUndefined();
	});
});

import { describe, expect, test } from "bun:test";

import type { LoadedClip } from "../src/clips";
import { actOf } from "../src/merc-act";

const { AnimationClip } = await import("three");

const loaded = (name: string): LoadedClip => ({
	clip: new AnimationClip(name, 2, []),
	info: { category: "taunt", length: 2, loop: false, name, title: name },
});

describe("actOf", () => {
	test("a class without the clip stands in his pose", () => {
		expect(actOf("scout", { clip: "conga" }, null, false)).toBeNull();
		expect(actOf("scout", undefined, null, false)).toBeNull();
	});

	test("a taunt item's hands are empty, also for a clip without a rule", () => {
		const clip = loaded("stand_melee");
		const plain = actOf("sniper", { clip: "stand_melee" }, clip, false);
		const taunt = { clip: "stand_melee", taunt: true };
		expect(plain?.armed).toBe(true);
		expect(actOf("sniper", taunt, clip, false)?.armed).toBe(false);
	});

	test("a taunt plays, and holds a moment of it on a still stage", () => {
		const clip = loaded("conga");
		const taunt = { clip: "conga", taunt: true };
		expect(actOf("scout", taunt, clip, false)?.hold).toBeUndefined();
		const held = actOf("scout", taunt, clip, true)?.hold ?? 0;
		expect(held).toBeGreaterThan(0);
		expect(held).toBeLessThan(1);
		// Asked for a moment, he holds that one.
		expect(actOf("scout", { ...taunt, hold: 0.9 }, clip, true)?.hold).toBe(0.9);
		// Every other clip starts where it did.
		expect(actOf("scout", { clip: "conga" }, clip, true)?.hold).toBeUndefined();
	});
});

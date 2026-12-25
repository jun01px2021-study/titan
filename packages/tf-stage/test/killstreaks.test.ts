import { describe, expect, test } from "bun:test";

import {
	eyesOf,
	killstreakerParticles,
	sheenColours,
} from "../src/killstreaks";

const FIRE_HORNS = 2002;

describe("sheen colours", () => {
	test("each of the game's seven has its own", () => {
		const bands = [1, 2, 3, 4, 5, 6, 7].map((sheen) =>
			sheenColours(sheen, "red")?.band.join()
		);
		expect(bands).not.toContain(undefined);
		expect(new Set(bands).size).toBe(7);
		expect(sheenColours(0, "red")).toBeUndefined();
		expect(sheenColours(8, "red")).toBeUndefined();
	});

	test("only Team Shine follows the team", () => {
		expect(sheenColours(1, "red")?.band).toEqual([200, 20, 15]);
		expect(sheenColours(1, "blu")?.band).toEqual([40, 98, 200]);
		expect(sheenColours(7, "blu")).toEqual(sheenColours(7, "red"));
	});
});

describe("the killstreaker in his eyes", () => {
	const streak = { killstreaker: FIRE_HORNS, sheen: 7 };

	test("plays the particles of its full strength in the sheen's colour", () => {
		expect(eyesOf(streak, { cls: "soldier" })).toEqual({
			colour: [1, 120 / 255, 1],
			effect: 22_002,
			points: ["eyeglow_L", "eyeglow_R"],
		});
		expect(killstreakerParticles(2008)).toBe(22_008);
	});

	test("the Demoman has it in his one eye", () => {
		expect(eyesOf(streak, { cls: "demoman" })?.points).toEqual(["eyeglow_R"]);
	});

	test("Team Shine colours it by his team", () => {
		const shine = { ...streak, sheen: 1 };
		const colour = (team?: "blu" | "red") =>
			eyesOf(shine, { cls: "spy", team })?.colour;
		expect(colour("blu")).toEqual([0, 92 / 255, 1]);
		expect(colour()).toEqual(colour("red"));
		expect(colour("red")).not.toEqual(colour("blu"));
	});

	test("there is none without a Professional killstreak and its sheen", () => {
		expect(eyesOf(null, { cls: "spy" })).toBeUndefined();
		expect(eyesOf({ sheen: 7 }, { cls: "spy" })).toBeUndefined();
		expect(eyesOf({ ...streak, sheen: 99 }, { cls: "spy" })).toBeUndefined();
	});
});

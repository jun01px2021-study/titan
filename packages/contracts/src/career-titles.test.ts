import { describe, expect, test } from "bun:test";
import {
	CAREER_TITLES,
	careerTitle,
	careerTitlesOf,
	PRESTIGE_TITLES,
	REBIRTH_TITLES,
} from "./career-titles";
import { MEDAL_ITEMS } from "./medal-items";
import { REBIRTH_MILESTONES } from "./rebirth-perks";

const HEX = /^[0-9A-F]{6}$/;
const SAYS_REBIRTH = /rebirth|\bR\d/i;

const keysAt = (rebirths: number, lifetimeLevel: number) =>
	careerTitlesOf({ lifetimeLevel, rebirths }).map((title) => title.key);

describe("career titles (#756)", () => {
	test("a player holds every title they reached", () => {
		expect(keysAt(9, 1200)).toEqual([]);
		expect(keysAt(10, 1200)).toEqual(["rebirth.10"]);
		expect(keysAt(0, 1201)).toEqual(["prestige.1"]);
		expect(keysAt(26, 2300)).toEqual([
			"rebirth.10",
			"rebirth.25",
			"prestige.1",
			"prestige.2",
			"prestige.3",
		]);
		expect(keysAt(50, 9000)).toEqual(CAREER_TITLES.map((title) => title.key));
	});

	test("each rebirth title sits on a milestone the perks list", () => {
		const milestones = REBIRTH_MILESTONES.map((m) => m.at);
		for (const title of REBIRTH_TITLES) {
			expect(milestones).toContain(title.from);
		}
	});

	test("each prestige title comes with the first medal of its metal", () => {
		PRESTIGE_TITLES.forEach((title, i) => {
			const medal = MEDAL_ITEMS.find((m) => m.id === `prestige-${i}-1`);
			expect(medal?.name.startsWith(title.metal)).toBe(true);
			const earned = (careerBest: number) =>
				medal?.earned({ careerBest } as never);
			expect(earned(title.from)).toBe(true);
			expect(earned(title.from - 1)).toBe(false);
		});
	});

	test("keys and names are unique, and no name says rebirth (#1916)", () => {
		const names = CAREER_TITLES.map((title) => title.name);
		expect(new Set(names).size).toBe(names.length);
		for (const title of CAREER_TITLES) {
			expect(careerTitle(title.key)).toBe(title);
			expect(title.name).not.toMatch(SAYS_REBIRTH);
			expect(title.color).toMatch(HEX);
		}
		expect(careerTitle("rebirth.11")).toBeNull();
		expect(careerTitle("prestige.6")).toBeNull();
	});
});

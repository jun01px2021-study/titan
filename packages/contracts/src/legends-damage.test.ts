import { describe, expect, test } from "bun:test";

import {
	frontLegend,
	LEGEND_CLASSES,
	LEGEND_DAMAGE_RULES,
	LEGEND_WEAK_POINT_BASE,
	LEGEND_WEAK_POINTS,
	LEGENDS_ALL_AWAKE_AT,
	legendDamageFor,
	legendRotationAt,
	legendStatusAt,
	nextLegend,
	targetLegend,
} from "./legends-hunt";

describe("legendDamageFor", () => {
	test("counts pay the table per occurrence", () => {
		expect(legendDamageFor("kill", 4, "soldier")).toBe(100);
		expect(legendDamageFor("finish_contract", 1, null)).toBe(1000);
	});

	test("amounts pay per unit and round down", () => {
		expect(legendDamageFor("heal", 199, "soldier")).toBe(9);
		expect(legendDamageFor("boss_damage", 150, "soldier")).toBe(150);
	});

	test("the weak point doubles a table line", () => {
		expect(legendDamageFor("destroy_building", 2, "engineer")).toBe(200);
		expect(legendDamageFor("destroy_building", 2, "soldier")).toBe(100);
	});

	test("a weak point outside the table pays its base, doubled", () => {
		expect(legendDamageFor("deflect", 3, "soldier")).toBe(150);
		expect(legendDamageFor("headshot_damage", 400, "heavy")).toBe(40);
		expect(legendDamageFor("deflect", 3, "heavy")).toBe(0);
	});

	test("nothing for unknown codes, no class or bad amounts", () => {
		expect(legendDamageFor("rocket_jump", 10, "soldier")).toBe(0);
		expect(legendDamageFor("deflect", 3, null)).toBe(0);
		expect(legendDamageFor("kill", 0, "soldier")).toBe(0);
		expect(legendDamageFor("kill", -5, "soldier")).toBe(0);
		expect(legendDamageFor("kill", Number.NaN, "soldier")).toBe(0);
	});

	test("every class has a weak point that deals damage", () => {
		for (const className of LEGEND_CLASSES) {
			const { code } = LEGEND_WEAK_POINTS[className];
			const inTable = LEGEND_DAMAGE_RULES.some((r) => r.code === code);
			expect(inTable || code in LEGEND_WEAK_POINT_BASE).toBe(true);
			expect(legendDamageFor(code, 100, className)).toBeGreaterThan(0);
		}
	});

	test("table lines are unique and positive", () => {
		const codes = LEGEND_DAMAGE_RULES.map((r) => r.code);
		expect(new Set(codes).size).toBe(codes.length);
		for (const rule of LEGEND_DAMAGE_RULES) {
			expect(rule.damage).toBeGreaterThan(0);
			expect(rule.per).toBeGreaterThan(0);
		}
	});
});

describe("frontLegend and nextLegend", () => {
	const roster = [
		{ slot: 3, status: "awake" as const },
		{ slot: 1, status: "beaten" as const },
		{ slot: 2, status: "awake" as const },
		{ slot: 5, status: "asleep" as const },
		{ slot: 4, status: "asleep" as const },
	];

	test("the front is the awake legend with the lowest slot", () => {
		expect(frontLegend(roster)?.slot).toBe(2);
	});

	test("the next is the asleep legend with the lowest slot", () => {
		expect(nextLegend(roster)?.slot).toBe(4);
	});

	test("null when none fits", () => {
		const done = [{ slot: 1, status: "beaten" as const }];
		expect(frontLegend(done)).toBeNull();
		expect(nextLegend(done)).toBeNull();
	});
});

interface Row {
	beatenAt: string | null;
	slot: number;
	status: "asleep" | "awake" | "beaten" | "escaped";
}

describe("targetLegend (#871)", () => {
	const seven = (over: Record<number, Row["status"]> = {}): Row[] =>
		[1, 2, 3, 4, 5, 6, 7].map((slot) => ({
			beatenAt: over[slot] === "beaten" ? "2026-12-22T20:54:58.000Z" : null,
			slot,
			status: over[slot] ?? "awake",
		}));

	test("the legend of the running turn, not the lowest slot", () => {
		// 19 Dec 2026 is an even UTC day: I to VII, III from 06:51 to 10:17.
		expect(targetLegend(seven(), new Date("2026-12-19T09:50:00Z"))?.slot).toBe(
			3
		);
		// 20 Dec runs VII to I: VII first.
		expect(targetLegend(seven(), new Date("2026-12-20T00:10:00Z"))?.slot).toBe(
			7
		);
	});

	test("a defeated legend has no turn: every moment has a target (#1614)", () => {
		const roster = seven({ 3: "beaten" });
		const start = Date.parse("2026-12-25T00:00:00Z");
		const slots = Array.from(
			{ length: 24 },
			(_, h) => targetLegend(roster, new Date(start + h * 3_600_000))?.slot
		);
		expect([...new Set(slots)]).toEqual([1, 2, 4, 5, 6, 7]);
		const rotation = legendRotationAt(new Date(start), roster);
		expect(rotation.today.map((t) => t.slot)).toEqual([1, 2, 4, 5, 6, 7]);
	});

	test("the API's rotation matches the target", () => {
		const at = new Date("2026-12-20T13:00:00Z");
		const rotation = legendRotationAt(at, seven());
		expect(rotation.reversed).toBe(true);
		expect(rotation.today.map((t) => t.numeral)).toEqual([
			"VII",
			"VI",
			"V",
			"IV",
			"III",
			"II",
			"I",
		]);
		expect(rotation.current.slot).toBe(targetLegend(seven(), at)?.slot ?? 0);
		expect(rotation.next.startsAt).toBe(rotation.current.endsAt);
	});

	test("every legend is awake from the rotation's start", () => {
		const late = { beatenAt: null, wakesAt: new Date("2026-12-26T12:00:00Z") };
		const end = new Date("2027-01-01T00:00:00Z");
		expect(legendStatusAt(late, end, new Date("2026-12-18T23:59:59Z"))).toBe(
			"asleep"
		);
		expect(legendStatusAt(late, end, LEGENDS_ALL_AWAKE_AT)).toBe("awake");
	});
});

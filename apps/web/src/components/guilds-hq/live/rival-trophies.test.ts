/// <reference types="bun" />
import { describe, expect, test } from "bun:test";

import type { GuildTrophy } from "@hype/contracts/guild-rivals";

import { hqRivalParts, trophyFrom } from "./rival-trophies";

// Monday 14 Dec 2026 starts week 51.
const MONDAY = "2026-12-14T00:00:00.000Z";

const trophy = (extra: Partial<GuildTrophy>): GuildTrophy => ({
	contract: null,
	id: "t",
	kind: "week-1",
	of: null,
	rivalTag: null,
	weekStart: MONDAY,
	wonAt: "2026-12-21T00:00:00.000Z",
	...extra,
});

const flag = {
	color: "#3b82f6",
	emblem: "shield",
	id: "g2",
	name: "Iron Wolves",
	tag: "IRON",
};

describe("trophies", () => {
	test("each kind gets the week and a short note", () => {
		expect(trophyFrom(trophy({ kind: "week-2", of: 12 }))).toEqual({
			engraved: "Week 51 · 2026",
			id: "t",
			kind: "week-2",
			label: "Week 51",
			note: "2nd of 12",
			wonAt: "2026-12-21T00:00:00.000Z",
		});
		expect(trophyFrom(trophy({ kind: "week-3" })).note).toBe("3rd");
		expect(
			trophyFrom(trophy({ kind: "rival-cup", rivalTag: "IRON" })).note
		).toBe("beat [IRON]");
		expect(
			trophyFrom(trophy({ contract: "Hold the Line", kind: "gold-contract" }))
				.note
		).toBe("Hold the Line");
		expect(trophyFrom(trophy({ kind: "gold-contract" })).note).toBe(
			"Gold contract"
		);
	});
});

describe("the HQ parts", () => {
	test("a rival and the shelf", () => {
		const parts = hqRivalParts({
			matched: true,
			rival: {
				guild: flag,
				matchedOn: {
					ourActive: 4,
					ourAverage: 900,
					theirActive: 5,
					theirAverage: 850,
				},
				memberCount: 6,
				ourScore: 300,
				theirScore: 420,
			},
			trophies: [trophy({ id: "a", kind: "rival-cup", rivalTag: "OWL" })],
			week: {
				endsAt: "2026-12-28T00:00:00.000Z",
				number: 52,
				startsAt: "2026-12-21T00:00:00.000Z",
			},
		});
		expect(parts.rivalPicked).toBe(true);
		expect(parts.rival).toMatchObject({
			guild: { tag: "IRON" },
			memberCount: 6,
			ourScore: 300,
			theirScore: 420,
		});
		expect(parts.trophies.map((t) => t.note)).toEqual(["beat [OWL]"]);
	});

	test("before the pairing: no rival yet, an empty shelf", () => {
		const parts = hqRivalParts({
			matched: false,
			rival: null,
			trophies: [],
			week: {
				endsAt: "2026-12-21T00:00:00.000Z",
				number: 51,
				startsAt: MONDAY,
			},
		});
		expect(parts).toEqual({ rival: null, rivalPicked: false, trophies: [] });
	});
});

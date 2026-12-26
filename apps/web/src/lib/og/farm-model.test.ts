/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import type { FarmVisit } from "@hype/contracts/farm-world";

import { FARM_STEAM_ID_RE, farmCard } from "./farm-model";

const crop = (
	bed: number,
	id: FarmVisit["crops"][number]["id"],
	name: string,
	stage: number
): FarmVisit["crops"][number] => ({
	bed,
	id,
	name,
	need: 10,
	plantedAt: "2026-12-20T10:00:00.000Z",
	progress: 0.5,
	stage,
	stageName: "Tree",
	water: 10,
	waterNeeded: 20,
});

const FARM: FarmVisit = {
	beds: 4,
	buildings: [],
	crop: null,
	crops: [
		crop(1, "cabbage", "Med Cabbage", 1),
		crop(2, "squash", "Sentry Squash", 3),
		crop(3, "cabbage", "Med Cabbage", 0),
	],
	friend: null,
	harvests: 1234,
	mine: false,
	next: null,
	player: {
		avatar: "https://avatars.steamstatic.com/a.jpg",
		name: "<#ff0000>Scout",
		nameColor: "",
		steamId: "76561190000000001",
	},
	previous: null,
	soils: [],
};

describe("farmCard", () => {
	test("shows whose farm it is, its crops and its harvests", () => {
		expect(farmCard(FARM)).toEqual({
			alt: "Scout's farm on titan.tf. Growing now: Med Cabbage, Sentry Squash.",
			art: {
				items: [
					"/arcade/farm/tf2/crops/cabbage-1.webp",
					"/arcade/farm/tf2/crops/squash-3.webp",
					"/arcade/farm/tf2/crops/cabbage-0.webp",
				].map((src) => ({ color: "#c9b48a", src, trim: true })),
				kind: "items",
			},
			facts: [
				{ label: "Harvests", value: "1,234" },
				{ label: "Growing", value: "3 of 4 beds" },
			],
			kind: "Titan Farm",
			person: {
				avatar: "https://avatars.steamstatic.com/a.jpg",
				name: "Scout",
			},
			text: "Growing now: Med Cabbage, Sentry Squash.",
			title: "Scout's farm",
		});
	});

	test("a farm with empty beds says so", () => {
		expect(farmCard({ ...FARM, crops: [] })).toMatchObject({
			art: { items: [], kind: "items" },
			text: "Nothing grows in its beds right now.",
		});
	});

	test("a player who is not known is not named", () => {
		const gone = { ...FARM.player, name: "Unknown player" };
		expect(farmCard({ ...FARM, player: gone })).toMatchObject({
			person: null,
			title: "A farm in Titan Farm",
		});
	});
});

test("only a SteamID64 is read", () => {
	expect(FARM_STEAM_ID_RE.test("76561190000000001")).toBe(true);
	for (const bad of ["", "1", "x.png", "76561190000000001/.."]) {
		expect(FARM_STEAM_ID_RE.test(bad)).toBe(false);
	}
});

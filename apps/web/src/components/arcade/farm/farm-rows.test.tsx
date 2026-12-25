/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import type {
	FarmCropState,
	FarmFriend,
	FarmState,
} from "@hype/contracts/farm";
import { FARM_CROPS } from "@hype/contracts/farm-catalog";
import type { FarmVisitWater } from "@hype/contracts/farm-world";
import { isValidElement } from "react";

import {
	bedRows,
	buildingRows,
	buildingsNote,
	canCollectIdle,
	checkInSeedText,
	farmFacts,
	friendRow,
	friendsNote,
	idleCropRows,
	idleStatus,
	landRow,
	seedRows,
	shopRows,
	soilRows,
	startBed,
	visitWater,
	weekNote,
} from "./farm-rows";

/**
 * A seed bag with crops left out, as an API that does not know a newer crop
 * answers it; the rows must count such a crop as 0.
 */
const bag = (some: Partial<FarmState["seeds"]>) => some as FarmState["seeds"];

const idlePay = (over: Partial<FarmState["idle"]> = {}): FarmState["idle"] => ({
	collect: { cents: 0, xp: 0 },
	perDay: { cents: 500, xp: 200 },
	perHour: { cents: 0, xp: 0 },
	today: { cents: 0, xp: 0 },
	waiting: { cents: 0, xp: 0 },
	...over,
});

// Midday UTC, so the dates read the same in any time zone the test runs in.
const farm = (over: Partial<FarmState> = {}): FarmState => ({
	beds: 5,
	bonusCap: 150,
	buildings: [],
	canHarvest: false,
	checkIn: { done: false, nextAt: "2026-12-08T12:00:00.000Z" },
	crop: null,
	crops: [],
	dripCap: 100,
	dripSeconds: 30,
	drips: 100,
	finds: { perDay: 3, today: 0 },
	friends: { perDay: 5, today: 2 },
	fullInSeconds: 0,
	harvests: 0,
	idle: idlePay(),
	land: { bed: 6, priceCents: 5000 },
	nextDripInSeconds: null,
	seeds: bag({ cabbage: 0, squash: 3 }),
	serverTime: "2026-12-07T12:00:00.000Z",
	soils: [0, 2, 0, 0, 3],
	week: {
		capCents: 150_000,
		paidCents: 1234,
		resetsAt: "2026-12-14T12:00:00.000Z",
	},
	...over,
});

const friend = (over: Partial<FarmFriend> = {}): FarmFriend => ({
	avatar: "https://avatars.example/a.jpg",
	crop: {
		id: "cabbage",
		name: "Med Cabbage",
		progress: 0.5,
		stage: 1,
		stageName: "Tree",
	},
	eligibleAt: null,
	growing: 1,
	name: "Kritzkrieg",
	steamId: "76561198860265736",
	wateredToday: false,
	...over,
});

const crop = (over: Partial<FarmCropState> = {}): FarmCropState => ({
	bed: 2,
	id: "corn",
	name: "Crit Corn",
	need: 150,
	plantedAt: "2026-12-07T11:00:00.000Z",
	progress: 0.5,
	stage: 1,
	stageName: "Tree",
	water: 150,
	waterNeeded: 300,
	...over,
});

describe("bedRows", () => {
	test("one row a bed, in order, each crop in its own bed", () => {
		const ripe = crop({ bed: 4, need: 0, progress: 1, stage: 3, water: 300 });
		const rows = bedRows(farm({ crop: ripe, crops: [crop(), ripe] }));
		expect(rows.map((r) => r.bed)).toEqual([1, 2, 3, 4, 5]);
		expect(rows[0]).toEqual({
			bed: 1,
			crop: null,
			progress: 0,
			ripe: false,
			soil: 0,
			stage: 0,
			water: 0,
		});
		expect(rows[1]).toMatchObject({
			crop: { id: "corn", name: "Crit Corn" },
			progress: 0.5,
			ripe: false,
			soil: 2,
			water: 300,
		});
		expect(rows[3]).toMatchObject({ ripe: true, stage: 3 });
	});

	test("the farm opens on the crop the server names, or on bed 1", () => {
		expect(startBed(farm({ crop: crop({ bed: 3 }) }))).toBe(3);
		expect(startBed(farm())).toBe(1);
	});
});

describe("the Idle pay menu", () => {
	test("every crop with its pay an hour and how many are ripe", () => {
		const rows = idleCropRows(
			farm({ crops: [crop({ need: 0 }), crop({ bed: 3 })] })
		);
		expect(rows.map((r) => r.id)).toEqual(FARM_CROPS.map((c) => c.id));
		expect(rows.find((r) => r.id === "corn")).toMatchObject({
			boost: null,
			pay: "$0.13 credits and 4 XP an hour",
			ripe: 1,
		});
		expect(rows.filter((r) => r.boost).map((r) => r.id)).toEqual([
			"cabbage",
			"pumpkin",
		]);
	});

	test("says what the farm earns, or why nothing can be collected", () => {
		expect(idleStatus(farm())).toBe("No crop is ripe now.");
		expect(
			idleStatus(farm({ idle: idlePay({ perHour: { cents: 27.5, xp: 8 } }) }))
		).toBe("Your ripe crops earn $0.27 credits and 8 XP an hour.");
		const waiting = { cents: 30, xp: 0 };
		expect(
			idleStatus(
				farm({ idle: idlePay({ today: { cents: 500, xp: 200 }, waiting }) })
			)
		).toContain("all of today's idle pay");
		expect(
			idleStatus(
				farm({
					idle: idlePay({ waiting }),
					week: {
						capCents: 20_000,
						paidCents: 20_000,
						resetsAt: "2026-12-14T12:00:00.000Z",
					},
				})
			)
		).toContain("this week's farm limit");
	});

	test("credits or XP alone can be collected", () => {
		expect(canCollectIdle(farm())).toBe(false);
		expect(
			canCollectIdle(farm({ idle: idlePay({ collect: { cents: 0, xp: 3 } }) }))
		).toBe(true);
	});
});

describe("the farm's buildings", () => {
	test("every one with its boost, its price and whether the farm has it", () => {
		const rows = buildingRows(farm({ buildings: ["greenhouse"] }));
		expect(rows.map((r) => [r.name, r.owned, r.price])).toEqual([
			["Sprinklers", false, 2500],
			["Greenhouse", true, 5000],
			["Dispenser Shed", false, 7500],
			["Silo", false, 10_000],
		]);
		expect(rows.map((r) => r.boost)).toEqual([
			"Idle pay gives 50% more XP.",
			"Idle pay gives 50% more credits.",
			"Idle pay gives 25% more credits and XP.",
			"Idle pay gives 25% more credits and XP.",
		]);
	});

	test("the Idle pay menu says what they add together", () => {
		expect(buildingsNote(farm())).toBeNull();
		expect(buildingsNote(farm({ buildings: ["greenhouse", "silo"] }))).toBe(
			"Your buildings give 75% more credits and 25% more XP."
		);
	});
});

describe("the Land menu", () => {
	test("the next plot for sale, or none once all are bought", () => {
		expect(landRow(farm())).toEqual({ bed: 6, price: 5000 });
		expect(landRow(farm({ land: null }))).toBeNull();
	});

	test("one row a bed with its soil and the next one", () => {
		const rows = soilRows(farm({ crops: [crop()] }));
		expect(rows.map((r) => r.bed)).toEqual([1, 2, 3, 4, 5]);
		expect(rows[0]).toMatchObject({
			cropId: null,
			lessWater: 0,
			next: { lessWater: 10, price: 2500, tier: 1 },
		});
		expect(rows[1]).toMatchObject({ cropId: "corn", lessWater: 20 });
		expect(rows[4]).toMatchObject({ lessWater: 30, next: null });
	});
});

describe("seedRows", () => {
	test("one row per catalogue crop, in catalogue order", () => {
		expect(seedRows(farm()).map((r) => r.id)).toEqual(
			FARM_CROPS.map((c) => c.id)
		);
	});

	test("counts come from the server's seed bag, 0 for a crop it leaves out", () => {
		const rows = seedRows(farm({ seeds: bag({ squash: 3 }) }));
		expect(rows.find((r) => r.id === "squash")?.count).toBe(3);
		expect(rows.find((r) => r.id === "pumpkin")?.count).toBe(0);
	});

	test("the note is the crop's water in words", () => {
		const squash = seedRows(farm()).find((r) => r.id === "squash");
		expect(squash).toMatchObject({
			name: "Sentry Squash",
			note: "60 drips to harvest",
		});
	});
});

describe("shopRows", () => {
	test("one row per catalogue crop, priced and owned from the server", () => {
		const rows = shopRows(farm({ seeds: bag({ cabbage: 2 }) }));
		expect(rows.map((r) => r.id)).toEqual(FARM_CROPS.map((c) => c.id));
		expect(rows.find((r) => r.id === "cabbage")?.owned).toBe(2);
		expect(rows.find((r) => r.id === "squash")?.owned).toBe(0);
	});

	test("facts and price of a crop", () => {
		const squash = shopRows(farm()).find((r) => r.id === "squash");
		expect(squash).toMatchObject({
			blurb: "Grows fast and fights back. A good first crop.",
			facts: ["60 drips to grow", "Pays $3.00 credits and 50 XP"],
			name: "Sentry Squash",
			price: 150,
		});
	});
});

describe("friendRow", () => {
	test("maps the server's friend to the sheet's row", () => {
		const row = friendRow(friend());
		expect(row).toMatchObject({
			crop: { id: "cabbage", name: "Med Cabbage" },
			growing: 1,
			id: "76561198860265736",
			lockedLabel: undefined,
			name: "Kritzkrieg",
			stageName: "Tree",
			watered: false,
		});
		expect(isValidElement(row.who)).toBe(true);
	});

	test("an empty plot has no crop and no stage", () => {
		const row = friendRow(friend({ crop: null, wateredToday: true }));
		expect(row.crop).toBeNull();
		expect(row.stageName).toBeUndefined();
		expect(row.watered).toBe(true);
	});

	test("a follow too new to water says from when", () => {
		const row = friendRow(friend({ eligibleAt: "2026-12-09T12:00:00.000Z" }));
		expect(row.lockedLabel).toBe("From Dec 9, 2026");
	});
});

describe("a visit", () => {
	const friendly: FarmVisitWater = { eligibleAt: null, wateredToday: false };

	test("a farm in one line", () => {
		expect(farmFacts({ beds: 5, crops: [1, 2], harvests: 1200 })).toBe(
			"1,200 harvests, 2 of 5 beds planted"
		);
		expect(farmFacts({ beds: 1, crops: [], harvests: 1 })).toBe(
			"1 harvest, nothing growing"
		);
	});

	test("only a friend gets the watering button", () => {
		expect(visitWater({ crops: [crop()], friend: null })).toBeNull();
		expect(visitWater({ crops: [crop()], friend: friendly })).toEqual({
			open: true,
			text: "Water",
		});
	});

	test("a button that cannot be pressed says why", () => {
		const said = (crops: FarmCropState[], over: Partial<FarmVisitWater> = {}) =>
			visitWater({ crops, friend: { ...friendly, ...over } });
		expect(said([])).toEqual({ open: false, text: "Nothing planted" });
		expect(said([crop()], { wateredToday: true })).toEqual({
			open: false,
			text: "Watered today",
		});
		expect(said([crop()], { eligibleAt: "2026-12-10T12:00:00.000Z" })).toEqual({
			open: false,
			text: "Water from Dec 10, 2026",
		});
		expect(said([crop({ need: 0 })])).toEqual({
			open: false,
			text: "Nothing to water",
		});
	});
});

describe("notes", () => {
	test("friends: today's count against the cap and the day's turn", () => {
		expect(friendsNote(2, 5)).toBe(
			"2 of 5 friends watered today. A new day starts at 00:00 UTC."
		);
		expect(friendsNote(1200, 5000)).toBe(
			"1,200 of 5,000 friends watered today. A new day starts at 00:00 UTC."
		);
	});

	test("week: farm pay against the cap and the reset day", () => {
		expect(weekNote(farm())).toBe(
			"Farm pay this week $12.34 credits of $1,500.00 credits. Resets Dec 14, 2026."
		);
	});

	test("check-in seeds: singular and plural", () => {
		expect(checkInSeedText(1)).toEqual({
			count: "1 seed",
			lead: "Check in once a day for bonus drips and a seed.",
		});
		expect(checkInSeedText(2)).toEqual({
			count: "2 seeds",
			lead: "Check in once a day for bonus drips and 2 seeds.",
		});
	});
});

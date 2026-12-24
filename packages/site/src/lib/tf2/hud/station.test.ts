import { describe, expect, test } from "bun:test";

import {
	boughtStats,
	STATION_CREDITS,
	STATION_UPGRADES,
	STATION_WEAPONS,
	upgradeOffer,
} from "./station";

describe("the upgrade station's sample", () => {
	test("the demoman's reads as TF2's own station does", () => {
		const upgrades = STATION_UPGRADES.demoman;
		expect(upgrades.map(upgradeOffer).slice(0, 3)).toEqual([
			"+20% Damage",
			"+2 clip size",
			"+50% Ammo Capacity",
		]);
		expect(boughtStats(upgrades)).toEqual([
			"+80% damage bonus",
			"+2 clip size",
			"+60% faster reload time",
		]);
		const canPay = upgrades.filter(
			({ bought, max, owned, price }) =>
				bought + owned < max && price <= STATION_CREDITS
		);
		expect(canPay.map(({ icon }) => icon)).toEqual(["speed"]);
	});

	test("no upgrade is past its last level, and tiles fit in four rows", () => {
		for (const upgrades of Object.values(STATION_UPGRADES)) {
			expect(upgrades.length).toBeLessThanOrEqual(8);
			for (const { bought, max, owned } of upgrades) {
				expect(bought + owned).toBeLessThanOrEqual(max);
			}
		}
	});

	test("a Spy opens on the Revolver", () => {
		expect(STATION_WEAPONS.spy.map(({ name }) => name)).toEqual([
			"Revolver",
			"Knife",
			"Sapper",
		]);
	});
});

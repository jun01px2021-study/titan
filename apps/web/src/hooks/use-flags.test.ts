import { describe, expect, test } from "bun:test";

import { isNavVisible, navGroups } from "@/config/nav";

import { withFlagDefaults } from "./use-flags";

const OFF = {
	arcade: true,
	botWithdrawals: true,
	challenges: false,
	crossServerChat: true,
	exchangeWithdrawals: true,
	fortune: false,
	hudBuilder: true,
	legendsHunt: false,
	wardrobe: false,
};

const navItems = navGroups.flatMap((g) => g.items);
const contractsEntry = navItems.find((i) => i.href === "/contracts");

describe("feature flags on the web", () => {
	test("the API answer overlays the registry defaults", () => {
		expect(withFlagDefaults(undefined)).toEqual({
			arcade: true,
			botWithdrawals: true,
			challenges: false,
			crossServerChat: true,
			exchangeWithdrawals: true,
			fortune: false,
			hudBuilder: true,
			legendsHunt: false,
			wardrobe: true,
		});
		expect(
			withFlagDefaults({ fortune: true, hudBuilder: false, wardrobe: false })
		).toEqual({
			arcade: true,
			botWithdrawals: true,
			challenges: false,
			crossServerChat: true,
			exchangeWithdrawals: true,
			fortune: true,
			hudBuilder: false,
			legendsHunt: false,
			wardrobe: false,
		});
		// Unknown keys and non-boolean values are ignored.
		expect(
			withFlagDefaults({ nope: true, wardrobe: "no" } as unknown as {
				wardrobe: boolean;
			})
		).toEqual({
			arcade: true,
			botWithdrawals: true,
			challenges: false,
			crossServerChat: true,
			exchangeWithdrawals: true,
			fortune: false,
			hudBuilder: true,
			legendsHunt: false,
			wardrobe: true,
		});
	});

	test("one Contracts entry with its tabs, no Challenges entry (#62)", () => {
		expect(navItems.map((i) => i.href)).not.toContain("/challenges");
		expect(contractsEntry?.children?.map((c) => c.href)).toEqual(
			expect.arrayContaining([
				"/contracts/daily",
				"/contracts/campaign",
				"/contracts/bounties",
			])
		);
		if (!contractsEntry) {
			return;
		}
		// The challenges flag gates campaign content, not the menu entry.
		expect(isNavVisible(contractsEntry, null, OFF)).toBe(true);
	});

	test("the Wardrobe sits in the Loadout, not in the nav on its own", () => {
		const hrefs = navGroups
			.flatMap((g) => g.items)
			.flatMap((i) => [i.href, ...(i.children ?? []).map((c) => c.href)]);
		expect(hrefs).not.toContain("/wardrobe");
		expect(hrefs).toContain("/loadout");
	});
});

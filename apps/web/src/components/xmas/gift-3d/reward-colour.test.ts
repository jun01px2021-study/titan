import { describe, expect, test } from "bun:test";
import { qualityHex } from "@hype/contracts/items";

import { QUALITY_COLOR } from "@/components/tf2/outpost/qualities";

import { rewardColour, rewardGlow, TOKEN_GLOW } from "./reward-colour";
import { adventReward, santaReward } from "./reward-kind";

const HEX = /^#[0-9a-f]{6}$/;
const BAT_ICON =
	"/assets/tf/icons/backpack/weapons/c_models/c_bat/c_bat_large.webp";

describe("rewardColour", () => {
	test("a titan quality is its rarity colour, any case", () => {
		expect(rewardColour("Legendary")).toBe(
			`#${qualityHex("Legendary").toLowerCase()}`
		);
		expect(rewardColour("mythic")).toBe(
			`#${qualityHex("Mythic").toLowerCase()}`
		);
	});

	test("a TF2 quality is TF2's own colour", () => {
		expect(rewardColour("Strange")).toBe(QUALITY_COLOR.strange);
		expect(rewardColour("Unusual")).toBe(QUALITY_COLOR.unusual);
		expect(rewardColour("Genuine")).toBe(QUALITY_COLOR.genuine);
		expect(rewardColour("Unique")).toBe(QUALITY_COLOR.unique);
		expect(rewardColour("Self-Made")).toBe(QUALITY_COLOR.selfmade);
		expect(rewardColour("Collector's")).toBe(QUALITY_COLOR.collectors);
	});

	test("unknown or no quality is the Common grey", () => {
		const common = `#${qualityHex("Common").toLowerCase()}`;
		expect(rewardColour("Sparkly")).toBe(common);
		expect(rewardColour("")).toBe(common);
		expect(rewardColour(null)).toBe(common);
		expect(rewardColour(undefined)).toBe(common);
	});

	test("always a #rrggbb colour", () => {
		for (const quality of ["Titanium", "Unusual", "Haunted", "?"]) {
			expect(rewardColour(quality)).toMatch(HEX);
		}
	});
});

describe("rewardGlow", () => {
	test("a model glows in its quality", () => {
		const bat = santaReward({
			id: "copy-1",
			image: BAT_ICON,
			itemId: "item-1",
			name: "Bat",
			quality: "Strange",
			type: "Weapon",
			valueCents: 100,
		});
		expect(bat.kind).toBe("model");
		expect(rewardGlow(bat)).toBe(QUALITY_COLOR.strange);
	});

	test("a card (item, chest, flair) glows in its quality", () => {
		const flair = adventReward({
			blurb: "",
			flairId: "f1",
			flairKind: "Nameplate",
			kind: "flair",
			name: "Frosty",
			quality: "Rare",
		});
		expect(rewardGlow(flair)).toBe(`#${qualityHex("Rare").toLowerCase()}`);
		expect(
			rewardGlow({
				image: null,
				kind: "card",
				mark: "chest",
				name: "Winter Chest",
				quality: "Unusual",
			})
		).toBe(QUALITY_COLOR.unusual);
	});

	test("currencies and Titan Plus keep the gold", () => {
		for (const kind of ["credits", "gems", "luckycoins", "plus"] as const) {
			expect(rewardGlow(adventReward({ amount: 5, kind }))).toBe(TOKEN_GLOW);
		}
	});

	test("no reward yet is gold", () => {
		expect(rewardGlow(null)).toBe(TOKEN_GLOW);
		expect(rewardGlow(undefined)).toBe(TOKEN_GLOW);
	});

	test("a quality reward never glows the token gold", () => {
		expect(rewardGlow({ kind: "token", token: "gems" })).not.toBe(
			rewardGlow({
				image: null,
				kind: "card",
				mark: "item",
				name: "Snow Cap",
				quality: "Epic",
			})
		);
	});
});

/// <reference types="bun" />

import { describe, expect, mock, test } from "bun:test";
import type { Blueprint, CraftItemDef } from "@hype/contracts/blueprints";
import { qualityColor } from "@hype/contracts/items";

mock.module("@/env", () => ({
	ENV: { NEXT_PUBLIC_APP_URL: "https://titan.tf" },
}));

const model = await import("./blueprint-model");
const { blueprintCard, blueprintDescription } = model;

const item = (name: string, quality: string): CraftItemDef => ({
	image: `/assets/images/items/${name}.png`,
	itemId: name,
	name,
	quality,
	type: "Material",
});
const KIT: Blueprint = {
	category: "tools",
	dailyLimit: null,
	description: "Turn 3 spare custom weapons into a kit.",
	id: "kit",
	inputs: [
		{
			count: 1,
			id: "blueprint",
			item: item("Kit Blueprint", "Rare"),
			match: { itemId: "Kit Blueprint" },
		},
		{ count: 3, id: "weapon", match: { type: "Custom Weapon" } },
	],
	name: "Repair kit",
	number: 1,
	output: { item: item("Kit", "Rare"), kind: "fixed", quantity: 2 },
};
const TRADE_UP: Blueprint = {
	category: "upgrade",
	dailyLimit: 5,
	description: "Ten items make a better one.",
	id: "up",
	inputs: [{ count: 10, id: "items", match: { quality: "Common" } }],
	name: "Trade up Common to Uncommon",
	number: 2,
	output: {
		average: 1250,
		entries: Array.from({ length: 12 }, (_, i) => ({
			item: item(`Prize ${i}`, "Uncommon"),
			weight: 1,
		})),
		kind: "pool",
		quality: "Uncommon",
	},
};

describe("blueprintCard", () => {
	test("a recipe shows the item it makes and what goes in", () => {
		expect(blueprintCard(KIT)).toEqual({
			alt: "Repair kit, a blueprint that turns Kit Blueprint + 3 custom weapons of any quality into 2 × Kit, on titan.tf.",
			art: {
				color: qualityColor("Rare"),
				kind: "item",
				src: "/assets/images/items/Kit.png",
			},
			facts: [
				{ label: "Items needed", value: "4" },
				{ label: "You get", value: "2" },
			],
			kind: "Blueprint",
			text: "Needs Kit Blueprint + 3 custom weapons of any quality. Gives 2 × Kit.",
			title: "Repair kit",
		});
	});

	test("a random result shows some of its items and its worth", () => {
		const card = blueprintCard(TRADE_UP);
		expect(card.art).toMatchObject({ caption: "1 of 12 items", kind: "items" });
		expect(card.art.kind === "items" && card.art.items).toHaveLength(9);
		expect(card.facts).toEqual([
			{ label: "Items needed", value: "10" },
			{ label: "Possible items", value: "12" },
			{ label: "Average worth", value: "$12.50" },
		]);
		expect(card.text).toBe(
			"Needs 10 Common items, plus credits when they are worth less than the average result. Gives 1 random Uncommon item."
		);
	});

	test("a daily limit shows when there is room for it", () => {
		expect(blueprintCard({ ...KIT, dailyLimit: 3 }).facts).toContainEqual({
			label: "Per day",
			value: "3",
		});
	});
});

describe("blueprintDescription", () => {
	test("the recipe comes before its own text", () => {
		expect(blueprintDescription(KIT)).toBe(
			"Needs Kit Blueprint + 3 custom weapons of any quality. Gives 2 × Kit. Turn 3 spare custom weapons into a kit."
		);
	});
});

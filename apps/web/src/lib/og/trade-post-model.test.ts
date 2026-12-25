/// <reference types="bun" />

import { describe, expect, mock, test } from "bun:test";
import type { MarketItem } from "@hype/contracts/market";
import type { TradePost } from "@hype/contracts/trade-posts";

mock.module("@/env", () => ({
	ENV: {
		NEXT_PUBLIC_APP_URL: "https://titan.tf",
		SERVER_URL: "http://localhost",
	},
}));

const { loadTradePost, tradePostCard } = await import("./trade-post-model");

const item = (name: string) =>
	({
		image: `/assets/${name}.png`,
		name,
		quality: "Epic",
	}) as unknown as MarketItem;

const offered = (name: string, over = {}) => ({
	gone: false,
	inventoryItemId: name,
	item: item(name),
	...over,
});

const post = (over: Partial<TradePost> = {}) =>
	({
		closedReason: null,
		code: "bcdfghj",
		has: { credits: 500, gems: 0, items: [offered("Hat"), offered("Pan")] },
		notes: "",
		status: "open",
		user: {
			avatar: "https://avatars.steamstatic.com/a_full.jpg",
			name: "#ff0000Heavy",
		},
		wants: [
			{ amount: null, item: item("Key"), kind: "item" },
			{ amount: 1234, item: null, kind: "credits" },
			{ amount: null, item: null, kind: "offers" },
		],
		...over,
	}) as unknown as TradePost;

describe("tradePostCard", () => {
	test("shows what is offered and what is wanted", () => {
		expect(tradePostCard(post())).toMatchObject({
			alt: "Trade post by Heavy on titan.tf: has Hat, Pan and $5.00 credits, wants Key, $12.34 credits or offers",
			art: {
				caption: "Offered",
				items: [{ src: "/assets/Hat.png" }, { src: "/assets/Pan.png" }],
				kind: "items",
			},
			facts: [
				{ label: "Items offered", value: "2" },
				{ label: "Credits offered", value: "$5.00" },
				{ label: "Items wanted", value: "1" },
			],
			person: { name: "Heavy" },
			text: "Wants Key, $12.34 credits or offers.",
			title: "Hat, Pan and 1 more",
		});
	});

	test("leaves out items that left or can no longer be traded", () => {
		const items = [
			offered("Hat", { gone: true }),
			offered("Pan", { stopped: "Locked" }),
		];
		const card = tradePostCard(post({ has: { credits: 0, gems: 3, items } }));
		expect(card).toMatchObject({
			art: { caption: "Wanted", items: [{ src: "/assets/Key.png" }] },
			title: "3 gems",
		});
		expect(JSON.stringify(card)).not.toContain("Hat");
		expect(JSON.stringify(card)).not.toContain("Pan");
	});

	test("a post with nothing left to show has the poster's avatar", () => {
		const has = { credits: 0, gems: 0, items: [] };
		expect(tradePostCard(post({ has, wants: [] }))).toMatchObject({
			alt: "Trade post by Heavy on titan.tf: wants offers",
			art: { kind: "avatar" },
			facts: [],
			title: "Looking for a trade",
		});
	});

	test("a closed or traded post gives no card", () => {
		expect(tradePostCard(post({ status: "traded" }))).toBeNull();
		for (const closedReason of ["owner", "expired", "staff"] as const) {
			const closed = post({ closedReason, status: "closed" });
			expect(tradePostCard(closed)).toBeNull();
		}
	});
});

describe("an address that names no post", () => {
	test("gives no card, without a read", async () => {
		const cards = await Promise.all(
			[undefined, "", "new", "%E0%A4%A", "bcdfghjk"].map(loadTradePost)
		);
		expect(cards.filter(Boolean)).toEqual([]);
	});
});

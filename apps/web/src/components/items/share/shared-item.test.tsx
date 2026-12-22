/// <reference types="bun" />
// "Share to feed" on an item (#1429): the draft it opens with, who may share
// one copy, and what a shared item's link opens on the store pages.
import { describe, expect, test } from "bun:test";
import type {
	HistoryEvent,
	HistoryPlayer,
	ItemHistory,
} from "@hype/contracts/item-history";
import type { SupplyOffer } from "@hype/contracts/supply";

import type { GiftShop, ShopItem } from "@/components/commerce/types";
import {
	allSwitches,
	renderWithSwitches,
} from "@/lib/testing/render-with-switches";

import { ShareToFeedButton } from "./share-to-feed";
import {
	giftOf,
	itemParam,
	mayShareCopy,
	offerOf,
	sharedText,
} from "./shared-item";

const ID = "5f2b8c1d9e7a4b3c2d1e0f9a";
const OWNER = "76561198000000001";

const gift = (id: string, legacyId: number | null) =>
	({ id, legacyId, name: id }) as ShopItem;
const shop: GiftShop = {
	cheatcodes: [],
	exppacks: [gift("exp", 30)],
	giftcards: [gift("card", 20)],
	plus: [gift(ID, null)],
};

const holder = (over: Partial<HistoryPlayer> = {}): HistoryPlayer => ({
	avatar: "",
	name: "Scoutmaster",
	nameColor: "",
	private: false,
	steamId: OWNER,
	...over,
});
const copy = (
	kind: ItemHistory["state"]["kind"],
	player: HistoryPlayer | null,
	events: HistoryEvent["event"][] = []
) => ({
	events: events.map((event) => ({ event }) as HistoryEvent),
	state: { holder: player, kind, since: "2026-12-20T00:00:00.000Z" },
});

describe("the share button", () => {
	test("opens a dialog and draws no composer before it is pressed", () => {
		const html = renderWithSwitches(
			<ShareToFeedButton
				name="Party Hat"
				target={{ place: "shop", ref: ID }}
			/>,
			allSwitches(true)
		);
		expect(html).toContain("Share to feed");
		expect(html).toContain('aria-haspopup="dialog"');
		expect(html).not.toContain("textbox");
	});
	test("starts the post with the item and the page it was shared from", () => {
		expect(sharedText("Party Hat", { place: "copy", ref: "12045" })).toBe(
			"#[Party Hat](/item/12045) "
		);
		expect(sharedText("Party Hat", { place: "shop", ref: ID })).toBe(
			`#[Party Hat](/shop?item=${ID}) `
		);
	});
});

describe("a shared item's link", () => {
	test("names an item, or nothing", () => {
		expect(itemParam({ item: ID.toUpperCase() })).toBe(ID);
		expect(itemParam({ item: ["42", "43"] })).toBe("42");
		expect(itemParam({ item: "<script>" })).toBeNull();
		expect(itemParam({})).toBeNull();
	});
	test("opens the gift on its shelf, by id or old number", () => {
		expect(giftOf(shop, ID)?.kind).toBe("plus");
		expect(giftOf(shop, "20")?.kind).toBe("giftcard");
		expect(giftOf(shop, "30")?.kind).toBe("exppack");
		expect(giftOf(shop, "99")).toBeNull();
		expect(giftOf(shop, null)).toBeNull();
		expect(giftOf(undefined, ID)).toBeNull();
	});
	test("opens the supply offer that holds the item", () => {
		const offers = [
			{ id: "a", items: [] },
			{ id: "b", items: [{ id: ID }] },
		] as unknown as SupplyOffer[];
		expect(offerOf(offers, ID)?.id).toBe("b");
		expect(offerOf(offers, "42")).toBeNull();
		expect(offerOf(offers, null)).toBeNull();
		expect(offerOf(undefined, ID)).toBeNull();
	});
});

describe("sharing one copy from its page", () => {
	const masked = holder({ private: true, steamId: null });
	test("everyone may, from a public inventory or the market", () => {
		expect(mayShareCopy(copy("held", holder()), null)).toBe(true);
		expect(mayShareCopy(copy("listed", masked), null)).toBe(true);
		expect(mayShareCopy(copy("used", null), null)).toBe(true);
	});
	test("a private player's copy, only that player", () => {
		const hidden = holder({ private: true });
		expect(mayShareCopy(copy("held", masked), null)).toBe(false);
		expect(mayShareCopy(copy("held", masked), OWNER)).toBe(false);
		expect(mayShareCopy(copy("held", hidden), "76561198000000002")).toBe(false);
		expect(mayShareCopy(copy("held", hidden), OWNER)).toBe(true);
	});
	test("nobody, while it is a wrapped present", () => {
		const wrapped = copy("held", holder(), ["wrapped", "traded"]);
		const opened = copy("held", holder(), ["unwrapped", "wrapped"]);
		expect(mayShareCopy(wrapped, OWNER)).toBe(false);
		expect(mayShareCopy(opened, OWNER)).toBe(true);
	});
});

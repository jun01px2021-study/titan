import { describe, expect, test } from "bun:test";

import { readItemMentions } from "./item-mentions";
import { readMentions } from "./mentions";
import { readPageKeys } from "./page-mention-schemas";
import {
	mapPageMentions,
	PAGE_CARDS_MAX,
	PAGE_KIND_LIST,
	PAGE_KINDS,
	type PageTarget,
	pageKey,
	pageOfKey,
	pageTargetHref,
	pageTargetOf,
	pageToken,
	plainPageMentions,
} from "./page-mentions";

const ID = "5f2b8c1d9e7a4b3c2d1e0f9a";
const TARGETS: PageTarget[] = [
	{ kind: "giveaway", ref: "12" },
	{ kind: "giveaway", ref: ID },
	{ kind: "contract", ref: ID },
	{ kind: "shop", ref: ID },
	{ kind: "listing", ref: "3201" },
	{ kind: "event", ref: ID },
	{ kind: "server", ref: ID },
	{ kind: "map", ref: "koth_harvest_final" },
	{ kind: "trade", ref: "bcd2345" },
	{ kind: "outpost", ref: ID },
	{ kind: "loadout", ref: "AbCdEfGh12" },
	{ kind: "coinflip", ref: "42" },
	{ kind: "jackpot", ref: "now" },
	{ kind: "legends", ref: "now" },
	{ kind: "guild", ref: "fix" },
	{ kind: "workshop", ref: ID },
	{ kind: "thread", ref: "1200" },
	{ kind: "post", ref: ID },
];

const found = (text: string) => {
	const pages: string[] = [];
	mapPageMentions(text, (page) => {
		pages.push(pageKey(page));
		return null;
	});
	return pages;
};

describe("page addresses", () => {
	test("every kind reads back from its address, key and token", () => {
		expect(new Set(TARGETS.map(({ kind }) => kind))).toEqual(
			new Set(PAGE_KIND_LIST)
		);
		for (const target of TARGETS) {
			expect(pageTargetOf(pageTargetHref(target))).toEqual(target);
			expect(pageOfKey(pageKey(target))).toEqual(target);
			expect(found(pageToken(target))).toEqual([pageKey(target)]);
		}
	});

	test("other fields, an end slash and a hash do not matter", () => {
		expect(pageTargetOf(`/shop?tab=hats&item=${ID}#top`)).toEqual({
			kind: "shop",
			ref: ID,
		});
		expect(pageTargetOf("/arcade/giveaways/12/")).toEqual({
			kind: "giveaway",
			ref: "12",
		});
	});

	test("a loadout link from before it moved still names it", () => {
		for (const path of ["/loadout/tf2", "/loadout/builder"]) {
			const page = pageTargetOf(`${path}?c=spy&l=AbCdEfGh12`);
			expect(page).toEqual({ kind: "loadout", ref: "AbCdEfGh12" });
			expect(page && pageTargetHref(page)).toBe("/loadout/shared/AbCdEfGh12");
		}
	});

	test("a loadout link with items on top names the saved one", () => {
		expect(pageTargetOf("/loadout/shared/AbCdEfGh12?c=spy")).toEqual({
			kind: "loadout",
			ref: "AbCdEfGh12",
		});
	});

	test("other pages name nothing", () => {
		for (const href of [
			"/market/posts",
			"/market/orders",
			"/arcade/giveaways",
			"/arcade/giveaways/new",
			"/contracts/campaign",
			"/shop",
			"/activity",
			`/activity/reply/${ID}`,
			"/arcade/coinflips/history",
			"/arcade/jackpot/history",
			"/events/new",
			"/guilds/discover",
			"/loadout/builder",
			"/loadout/shared",
			"/loadout/shared?c=spy&primary=61",
			"/maps",
			"/market/posts/new",
			"/outpost/mine",
			"/servers/parties",
			`/workshop/collections/${ID}`,
			`/shop/${ID}`,
			`//evil.example/market/${ID}`,
		]) {
			expect(pageTargetOf(href)).toBeNull();
		}
	});
});

describe("pages in a text", () => {
	test("a bare titan.tf address is a page, without the sentence's end", () => {
		const text = "join https://titan.tf/arcade/giveaways/12. Now!";
		expect(found(text)).toEqual(["giveaway:12"]);
		expect(mapPageMentions(text, () => "HERE")).toBe("join HERE. Now!");
		expect(found(`https://www.titan.tf/shop?item=${ID}`)).toEqual([
			`shop:${ID}`,
		]);
	});

	test("code, written links and other sites stay as they are", () => {
		for (const text of [
			"`https://titan.tf/arcade/giveaways/12`",
			"[mine](https://titan.tf/arcade/giveaways/12)",
			"https://titan.tf.evil.example/arcade/giveaways/12",
			"https://example.com/arcade/giveaways/12",
		]) {
			expect(found(text)).toEqual([]);
		}
	});

	test("an item card keeps its own name and stays an item", () => {
		const card = `#[Golden Pan](/market/${ID})`;
		expect(found(card)).toEqual([]);
		expect(readItemMentions(card)).toHaveLength(1);
	});

	test("the stored text never holds a name, and plain text says the kind", () => {
		const text = `see ${pageToken({ kind: "giveaway", ref: "12" })}`;
		expect(text).toBe("see #[Giveaway](/arcade/giveaways/12)");
		expect(plainPageMentions(text)).toBe("see Giveaway");
	});

	test("a page mentions no player, so nobody is notified", () => {
		for (const target of TARGETS) {
			expect(readMentions(pageToken(target))).toEqual([]);
		}
	});
});

describe("page keys of a request", () => {
	test("each page once, nothing that is no page, at most a page of posts", () => {
		expect(readPageKeys("giveaway:12,giveaway:12,guild:x,shop:,:1")).toEqual([
			{ kind: "giveaway", ref: "12" },
		]);
		const many = Array.from({ length: 90 }, (_, i) => `giveaway:${i}`);
		expect(readPageKeys(many.join(","))).toHaveLength(PAGE_CARDS_MAX);
	});

	test("games of chance are 18+", () => {
		expect(PAGE_KIND_LIST.filter((kind) => PAGE_KINDS[kind].adult)).toEqual([
			"giveaway",
			"coinflip",
			"jackpot",
		]);
	});
});

// Item tiles on system posts (#840): what a stored payload shows, what stays
// hidden, and which rows make up one lottery contribution. No database needed.
import { describe, expect, test } from "bun:test";
import type { BountyHead } from "@hype/contracts/bounty-head";
import { PRESENT_NAME } from "@hype/contracts/gift-wrap";
import type { ItemCopyView } from "@hype/contracts/item-copy";

import type { CopyState, LinkedItem } from "../core/item-links";
import { latestBatch } from "./activity-items";
import { itemRefOf } from "./held-items";
import { groupRefs, mergeFinds, POST_ITEMS_KEPT } from "./item-refs";
import { postItemsOf, storedItems } from "./post-items";
import { describeSystemPost } from "./system-post-describe";

const HAT = "65f0000000000000000000b1";
const HOLDER = "65f0000000000000000000c1";
const ctx = { actorName: "Ana", postId: "65f0000000000000000000a1" };

const hat: LinkedItem = {
	fn: "",
	id: HAT,
	image: "/assets/images/items/hat.png",
	name: "Fancy Hat",
	quality: "Rare",
	type: "Hat",
};

const show = (
	itemRefs: { count?: number; itemId?: string; serial?: number }[],
	copy: Partial<CopyState> = {},
	itemTotal = itemRefs.length
) =>
	postItemsOf(
		{ itemRefs, itemTotal },
		{
			copies: new Map([
				["7", { itemId: HAT, privateOwner: null, wrapped: false, ...copy }],
			]),
			definitions: new Map([[HAT, hat]]),
		}
	);

describe("storedItems", () => {
	test("a post that only stored a count has no items", () => {
		expect(storedItems({ items: 3, valueCents: 500 })).toBeNull();
		expect(storedItems({ itemRefs: [], itemTotal: 3 })).toBeNull();
		expect(storedItems(null)).toBeNull();
	});

	test("drops malformed entries and keeps no more than a post needs", () => {
		const good = { itemId: HAT, serial: 7 };
		expect(
			storedItems({
				itemRefs: [good, null, "x", { itemId: "nope" }, { serial: "7" }],
				itemTotal: 5,
			})
		).toEqual({ itemRefs: [good], itemTotal: 5 });
		const many = Array.from({ length: 20 }, () => good);
		const stored = storedItems({ itemRefs: many });
		expect(stored?.itemRefs).toHaveLength(POST_ITEMS_KEPT);
		expect(stored?.itemTotal).toBe(POST_ITEMS_KEPT);
	});

	test("rare finds: by item, or by name when that is all there is", () => {
		const old = { name: "Old #ff0000Hat", quality: "Legendary" };
		const items = [
			{ count: 3, itemId: HAT, name: "Fancy Hat", quality: "Rare" },
			old,
		];
		expect(storedItems({ how: "drop", items, total: 9 })).toEqual({
			itemRefs: [{ count: 3, itemId: HAT }, old],
			itemTotal: 9,
		});
	});
});

describe("storedItems of a trade", () => {
	const copy = { id: "a1", itemId: HAT, name: "Fancy Hat", serial: 7 };
	const things = [
		copy,
		{ id: "a1", name: PRESENT_NAME, serial: 8 },
		{ id: "a2", name: "Old Hat" },
		{ id: "a3", name: "Credits" },
		{ id: "a4", name: PRESENT_NAME },
	];

	test("each item by its copy, or by name in an older post", () => {
		expect(storedItems({ things, total: 6 }, "trade_sold")).toEqual({
			itemRefs: [
				{ itemId: HAT, serial: 7 },
				{ serial: 8 },
				{ name: "Old Hat" },
			],
			itemTotal: 4,
		});
		const paid = { things: [{ id: "a3", name: "Gems" }], total: 1 };
		expect(storedItems(paid, "trade_posted")).toBeNull();
	});

	test("a TF2 item is none of titan's items", () => {
		const tf2 = { things: [{ id: "a5", name: "Fancy Hat", tf2: true }] };
		expect(storedItems({ ...tf2, total: 1 }, "trade_posted")).toBeNull();
	});

	test("the names of other events are no items", () => {
		expect(storedItems({ things, total: 6 }, "thread_new")).toBeNull();
	});

	test("tiles name the items; an older post keeps its words", () => {
		const items = show([{ itemId: HAT, serial: 7 }]);
		const read = (rows: object[]) =>
			describeSystemPost(
				"trade_posted",
				{ count: 1, things: rows, total: 1 },
				{ ...ctx, items }
			);
		expect(read([copy])).toMatchObject({
			subtitle: "",
			title: "Ana posted a trade",
		});
		expect(read([{ id: "a2", name: "Old Hat" }])?.subtitle).toBe("Old Hat.");
	});
});

describe("postItemsOf", () => {
	test("a tag keeps its colour codes beside its plain name", () => {
		const tag = {
			...hat,
			colouredName: "#ff0000Re#0000ffd Tag",
			name: "Red Tag",
			type: "Name Tag",
		};
		const [tile] =
			postItemsOf(
				{ itemRefs: [{ count: 2, itemId: HAT }], itemTotal: 2 },
				{ copies: new Map(), definitions: new Map([[HAT, tag]]) }
			)?.list ?? [];
		expect(tile).toMatchObject({
			colouredName: tag.colouredName,
			count: 2,
			name: "Red Tag",
		});
	});

	test("a copy opens its own page, an item without a serial the catalog's", () => {
		const copy = show([{ itemId: HAT, serial: 7 }], {}, 9);
		expect(copy?.list.map((item) => item.href)).toEqual(["/item/7"]);
		expect(copy?.list[0]).toMatchObject({ name: "Fancy Hat", quality: "Rare" });
		expect(copy?.list[0]).not.toHaveProperty("count");
		expect(copy?.more).toBe(8);
		expect(show([{ itemId: HAT }])?.list[0]?.href).toBe(`/items/${HAT}`);
	});

	test("several of one item are one tile with a count", () => {
		const out = show(
			[
				{ itemId: HAT, serial: 7 },
				{ count: 2, itemId: HAT },
			],
			{},
			9
		);
		expect(out?.list).toHaveLength(1);
		expect(out?.list[0]).toMatchObject({ count: 3, href: `/items/${HAT}` });
		expect(out?.more).toBe(6);
	});

	test("the best quality first, else as stored", () => {
		const qualities = ["Epic", "Mythic", "Epic", "Legendary"];
		const ids = qualities.map((_, i) => `65f00000000000000000000${i}`);
		const out = postItemsOf(
			{ itemRefs: ids.map((itemId) => ({ itemId })), itemTotal: 9 },
			{
				copies: new Map(),
				definitions: new Map(
					ids.map((id, i) => [id, { ...hat, id, quality: qualities[i] ?? "" }])
				),
			}
		);
		expect(out?.list.map(({ id }) => id)).toEqual(
			[1, 3, 0, 2].map((i) => ids[i] ?? "")
		);
		expect(out?.more).toBe(5);
	});

	test("a weapon with random stats has the name it was rolled (#1838)", () => {
		const out = postItemsOf(
			{ itemRefs: [{ itemId: HAT, serial: 7 }], itemTotal: 1 },
			{
				copies: new Map([
					["7", { itemId: HAT, privateOwner: null, wrapped: false }],
				]),
				definitions: new Map([[HAT, hat]]),
				marks: new Map([[7, { weaponName: "Rapid Scattergun of Embers" }]]),
			}
		);
		expect(out?.list[0]?.name).toBe("Rapid Scattergun of Embers");
	});

	test("a copy brings its wear and effect, unless its inventory is private", () => {
		const marks = {
			unusual: { id: 13, name: "Burning Flames" },
			wear: { left: 212, max: 400, name: "Field-Tested", percent: 53 },
		};
		const listOf = (privateOwner: string | null) =>
			postItemsOf(
				{
					itemRefs: [
						{ itemId: HAT, serial: 7 },
						{ itemId: HAT, serial: 8 },
					],
					itemTotal: 2,
				},
				{
					copies: new Map(
						["7", "8"].map((serial) => [
							serial,
							{ itemId: HAT, privateOwner, wrapped: false },
						])
					),
					definitions: new Map([[HAT, hat]]),
					marks: new Map([[7, marks]]),
				}
			)?.list;
		expect(listOf(null)).toMatchObject([
			{ href: "/item/7", serial: 7, ...marks },
			{ href: "/item/8", serial: 8 },
		]);
		const hidden = listOf(HOLDER);
		expect(hidden).toHaveLength(1);
		expect(hidden?.[0]).toMatchObject({ count: 2, href: `/items/${HAT}` });
		expect(JSON.stringify(hidden)).not.toContain("Burning Flames");
		expect(hidden?.[0]).not.toHaveProperty("serial");
	});

	test("a copy brings its level, paint and gift; several show none", () => {
		const at = "2026-12-20T00:00:00.000Z";
		const own: ItemCopyView = {
			gift: { at, giver: null, kind: "gift", via: null },
			level: 42,
		};
		const paint = { at, key: "red", spec: "FF0000" };
		const listOf = (marks: Map<number, ItemCopyView>) =>
			postItemsOf(
				{
					itemRefs: [
						{ itemId: HAT, serial: 7 },
						{ itemId: HAT, serial: 8 },
					],
					itemTotal: 2,
				},
				{
					copies: new Map(
						["7", "8"].map((serial) => [
							serial,
							{ itemId: HAT, privateOwner: null, wrapped: false },
						])
					),
					definitions: new Map([[HAT, hat]]),
					marks,
				}
			)?.list;
		expect(listOf(new Map([[7, { ...own, paint }]]))).toMatchObject([
			{ href: "/item/7", serial: 7, ...own, paint },
			{ href: "/item/8", serial: 8 },
		]);
		const several = listOf(new Map([[7, own]]));
		expect(several).toHaveLength(1);
		expect(several?.[0]).toMatchObject({ count: 2, href: `/items/${HAT}` });
		expect(several?.[0]).not.toHaveProperty("gift");
		expect(several?.[0]).not.toHaveProperty("level");
	});

	describe("an Unusual find", () => {
		const flames = { id: 13, name: "Burning Flames" };
		const beams = { id: 17, name: "Sunbeams" };
		const find = (effect: string, serial?: number, count?: number) => ({
			...(count && { count }),
			effect,
			itemId: HAT,
			name: "Fancy Hat",
			quality: "Rare",
			...(serial && { serial }),
		});
		const listOf = (items: object[], open: number[], hidden: number[] = []) =>
			postItemsOf(
				storedItems({ items, total: items.length }, "unusual_drop") ?? {
					itemRefs: [],
					itemTotal: 0,
				},
				{
					copies: new Map(
						[...open, ...hidden].map((serial) => [
							String(serial),
							{
								itemId: HAT,
								privateOwner: hidden.includes(serial) ? HOLDER : null,
								wrapped: false,
							},
						])
					),
					definitions: new Map([[HAT, hat]]),
				}
			)?.list;

		test("two copies with their own effects are two tiles", () => {
			const items = [find(flames.name, 7), find(beams.name, 8)];
			const list = listOf(items, [7, 8]);
			expect(list).toMatchObject([
				{ href: "/item/7", serial: 7, unusual: flames },
				{ href: "/item/8", serial: 8, unusual: beams },
			]);
			expect(list?.some(({ count }) => count)).toBe(false);
		});

		test("two with the same effect stay two copies", () => {
			const items = [find(flames.name, 7), find(flames.name, 8)];
			expect(listOf(items, [7, 8])?.map(({ href }) => href)).toEqual([
				"/item/7",
				"/item/8",
			]);
		});

		test("a private copy shows its effect, and not which copy it is", () => {
			const items = [find(flames.name, 7), find(beams.name, 8)];
			const list = listOf(items, [], [7, 8]);
			expect(list).toMatchObject([{ unusual: flames }, { unusual: beams }]);
			for (const tile of list ?? []) {
				expect(tile.href).toBe(`/items/${HAT}`);
				expect(tile).not.toHaveProperty("serial");
			}
		});

		test("an older post without serials counts one effect only", () => {
			const items = [
				find(flames.name, undefined, 2),
				find(beams.name),
				find(flames.name),
			];
			expect(listOf(items, [])).toMatchObject([
				{ count: 3, unusual: flames },
				{ unusual: beams },
			]);
		});
	});

	test("a copy in a private inventory opens the catalog page", () => {
		const out = show([{ itemId: HAT, serial: 7 }], { privateOwner: HOLDER });
		expect(out?.list[0]?.href).toBe(`/items/${HAT}`);
		expect(JSON.stringify(out)).not.toContain(HOLDER);
	});

	test("a bounty head copy brings its head, unless its inventory is private", () => {
		const head: BountyHead = {
			amountCents: 500,
			class: "spy",
			claimedAt: "2026-12-21T00:00:00.000Z",
			items: [],
			server: null,
			team: "red",
			victim: { name: "Bo", steamId: "76561198200009101" },
		};
		const listOf = (privateOwner: string | null) =>
			postItemsOf(
				{ itemRefs: [{ itemId: HAT, serial: 7 }], itemTotal: 1 },
				{
					copies: new Map([
						["7", { itemId: HAT, privateOwner, wrapped: false }],
					]),
					definitions: new Map([[HAT, hat]]),
					marks: new Map([[7, { head }]]),
				}
			)?.list[0];
		expect(listOf(null)?.head).toEqual(head);
		expect(listOf(HOLDER)?.head).toBeUndefined();
	});

	test("a present never says what is in it", () => {
		const out = show([{ itemId: HAT, serial: 7 }], { wrapped: true });
		expect(out?.list).toHaveLength(1);
		expect(out?.list[0]?.id).toBe("");
		expect(JSON.stringify(out)).not.toContain("Fancy Hat");
		expect(JSON.stringify(out)).not.toContain(HAT);
	});

	test("an item that cannot be shown counts as one more", () => {
		const gone = "65f0000000000000000000b9";
		expect(show([{ itemId: HAT }, { itemId: gone }])?.more).toBe(1);
		expect(show([{ itemId: gone }])).toBeNull();
	});
});

describe("what a post stores", () => {
	test("copies of one item are one ref, but not heads and presents", () => {
		const head = "65f0000000000000000000b2";
		const refs = [
			{ itemId: HAT, serial: 7 },
			{ itemId: head, serial: 8 },
			{ serial: 10 },
			{ itemId: HAT, serial: 9 },
			{ itemId: head, serial: 11 },
			{ serial: 12 },
		];
		expect(groupRefs(refs, new Set([head]))).toEqual([
			{ count: 2, itemId: HAT },
			{ itemId: head, serial: 8 },
			{ serial: 10 },
			{ itemId: head, serial: 11 },
			{ serial: 12 },
		]);
	});

	test("finds of one item are one, the best quality first", () => {
		const pan = { itemId: HAT, name: "Pan", quality: "Legendary", serial: 7 };
		const crown = { name: "Crown", quality: "Mythic" };
		expect(mergeFinds([pan, crown, { ...pan, count: 2 }, crown])).toEqual([
			{ count: 2, ...crown },
			{ count: 3, itemId: HAT, name: "Pan", quality: "Legendary" },
		]);
		expect(mergeFinds([pan])).toEqual([pan]);
	});

	test("a present by its serial alone, or not at all", () => {
		expect(itemRefOf({ itemId: HAT, serial: 7 })).toEqual({
			itemId: HAT,
			serial: 7,
		});
		expect(itemRefOf({ itemId: HAT })).toEqual({ itemId: HAT });
		expect(itemRefOf({ itemId: HAT, serial: 7, wrap: {} })).toEqual({
			serial: 7,
		});
		expect(itemRefOf({ itemId: HAT, wrap: {} })).toBeNull();
	});

	test("only the newest contribution's rows", () => {
		const first = new Date("2026-12-21T10:00:00Z");
		const second = new Date("2026-12-21T10:00:30Z");
		const rows = [
			{ createdAt: first, id: 1 },
			{ createdAt: second, id: 2 },
			{ createdAt: second, id: 3 },
		];
		expect(latestBatch(rows).map((row) => row.id)).toEqual([2, 3]);
		expect(latestBatch([])).toEqual([]);
	});
});

describe("describeSystemPost with items", () => {
	const payload = { items: 2, valueCents: 1250 };

	test("a contribution keeps its sentence and carries its items", () => {
		const items = show([{ itemId: HAT, serial: 7 }], {}, 2);
		const out = describeSystemPost("lottery_contribution", payload, {
			...ctx,
			items,
		});
		expect(out?.title).toBe("Ana has contributed 2 items");
		expect(out?.items?.list).toHaveLength(1);
		expect(out?.items?.more).toBe(1);
	});

	test("tiles name the finds; an older post names one they miss", () => {
		const find = { count: 3, itemId: HAT, name: "Fancy Hat", quality: "Rare" };
		const old = { ...find, itemId: undefined };
		const read = (found: object[], total = 3) =>
			describeSystemPost(
				"rare_drop",
				{ how: "unbox", items: found, total },
				{ ...ctx, items: show([{ count: 3, itemId: HAT }], {}, total) }
			);
		expect(read([find])?.title).toBe("Ana unboxed 3 rare items");
		expect(read([find])?.subtitle).toBe("");
		expect(read([old])?.subtitle).toBe("");
		expect(read([old, { name: "Lost Hat" }], 4)?.subtitle).toBe(
			"3x Fancy Hat and Lost Hat."
		);
	});

	test("a full list of items needs no words", () => {
		const [tile] = show([{ itemId: HAT }])?.list ?? [];
		const list = tile
			? Array.from({ length: POST_ITEMS_KEPT }, () => tile)
			: [];
		const out = describeSystemPost(
			"rare_drop",
			{ how: "drop", items: [{ name: "Fancy Hat" }], total: 9 },
			{ ...ctx, items: { list, more: 4 } }
		);
		expect(out?.subtitle).toBe("");
	});

	test("an old contribution has no items field", () => {
		const out = describeSystemPost("lottery_contribution", payload, ctx);
		expect(out?.title).toBe("Ana has contributed 2 items");
		expect(out && "items" in out).toBe(false);
	});
});

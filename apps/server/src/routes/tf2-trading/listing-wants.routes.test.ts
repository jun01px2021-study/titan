// The wants of Outpost listings (#1367): quantities and unusual effects on
// wanted items, the search for them, and the prices in keys and metal that
// became items.
import { beforeEach, describe, expect, test } from "bun:test";

import type { Listing, ListingPage } from "@hype/contracts/tf2-trading/listing";
import { formatPrice } from "@hype/contracts/tf2-trading/price";

import {
	board,
	call,
	DEFINDEX,
	db,
	EFFECT,
	expectError,
	listingInput,
	makeUser,
	nextAssetId,
	ok,
	postListing,
	postPath,
	registerOutpostSuite,
	type SessionUser,
	scattergun,
} from "./testing/kit";

const { carryOverCurrencyWants, itemsOfPrice } = await import(
	"../../services/tf2/trading/listings/currency-wants"
);

registerOutpostSuite();

beforeEach(async () => {
	await db.Tf2TradePostModel.deleteMany({});
});

const captain = (effect?: number) => ({
	kind: "item",
	spec: {
		defindex: DEFINDEX.teamCaptain,
		...(effect === undefined ? {} : { effect, quality: "unusual" }),
	},
});

const wanting = (owner: SessionUser, ...wants: unknown[]): Promise<Listing> =>
	postListing(owner, { wants });

/** The listings a search on the wanted side finds. */
async function found(query: string): Promise<string[]> {
	const page = await ok<ListingPage>(
		await call("GET", `/listings?side=want&${query}`)
	);
	return page.items.map((listing) => listing.id);
}

const itemsOf = (listing: Listing) =>
	listing.wants.map((want) =>
		want.kind === "item" ? [want.quantity, want.item.spec.defindex] : want
	);

describe("a wanted item", () => {
	test("has a quantity, a quality and an effect, and is named by them", async () => {
		const listing = await wanting(await makeUser(), {
			...captain(EFFECT.burningFlames),
			quantity: 2,
		});
		expect(listing.wants).toEqual([
			{
				item: expect.objectContaining({
					name: "Burning Flames Team Captain",
					spec: {
						defindex: DEFINDEX.teamCaptain,
						effect: EFFECT.burningFlames,
						quality: "unusual",
					},
				}),
				kind: "item",
				quantity: 2,
			},
		]);
	});

	test("400 for an effect its kind of item does not have", async () => {
		const owner = await makeUser();
		const assetId = nextAssetId();
		board.setBackpack(owner.steamId, [scattergun(assetId)]);
		for (const spec of [
			{ defindex: DEFINDEX.teamCaptain, effect: EFFECT.hot },
			{ defindex: DEFINDEX.scattergun, effect: EFFECT.burningFlames },
			{ defindex: DEFINDEX.key, effect: EFFECT.burningFlames },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one request after another
			const res = await call("POST", "/listings", owner, {
				body: listingInput(owner, [assetId], {
					wants: [{ kind: "item", spec }],
				}),
			});
			await expectError(res, 400, "VALIDATION_ERROR");
		}
	});
});

describe("searching what traders want", () => {
	test("by an effect's name, with or without an item", async () => {
		const owner = await makeUser();
		const burning = await wanting(owner, captain(EFFECT.burningFlames));
		const anyCaptain = await wanting(owner, captain());
		await wanting(owner, captain(EFFECT.scorchingFlames));
		await wanting(owner, { kind: "item", spec: { defindex: DEFINDEX.key } });

		// An effect alone: only who asks for it, not every open want.
		expect(await found("q=burning+flames")).toEqual([burning.id]);
		// With the item: who takes any Team Captain takes this one too.
		expect(await found("q=burning+flames+captain")).toEqual([
			anyCaptain.id,
			burning.id,
		]);
		expect(await found("q=team+captain&effect=13")).toEqual([
			anyCaptain.id,
			burning.id,
		]);
		expect(await found("quality=unusual&effect=13")).toEqual([burning.id]);
	});

	test("both ids of an effect the game has twice under one name", async () => {
		const owner = await makeUser();
		const one = await wanting(owner, captain(EFFECT.cloudyMoon));
		const two = await wanting(owner, captain(EFFECT.cloudyMoonAgain));
		for (const query of ["q=cloudy+moon", `effect=${EFFECT.cloudyMoon}`]) {
			// biome-ignore lint/performance/noAwaitInLoops: one request after another
			expect(await found(query)).toEqual([two.id, one.id]);
		}
	});
});

describe("prices from before wants had a quantity", () => {
	test("a price is keys and as few pieces of metal as it takes", () => {
		expect(itemsOfPrice({ keys: 30, scrap: 0 })).toEqual([
			{ defindex: DEFINDEX.key, quantity: 30 },
		]);
		expect(itemsOfPrice({ keys: 0, scrap: 22 })).toEqual([
			{ defindex: DEFINDEX.refined, quantity: 2 },
			{ defindex: DEFINDEX.reclaimed, quantity: 1 },
			{ defindex: DEFINDEX.scrap, quantity: 1 },
		]);
	});

	test("are shown as written until they become items, once", async () => {
		const owner = await makeUser();
		const listing = await postListing(owner);
		const price = { keys: 2, scrap: 13 };
		await db.Tf2TradePostModel.collection.updateOne(
			{ _id: new db.mongoose.Types.ObjectId(listing.id) },
			{
				$set: {
					wants: [
						{ kind: "currency", price },
						{ kind: "offers", text: "any craft hat" },
					],
				},
			}
		);
		const read = async () =>
			ok<Listing>(await call("GET", postPath(listing), null));
		const offers = { kind: "offers", text: "any craft hat" } as const;
		expect((await read()).wants).toEqual([
			{ kind: "offers", text: formatPrice(price) },
			offers,
		]);

		expect(await carryOverCurrencyWants(board.deps.catalog)).toBe(1);
		const carried = await read();
		expect(itemsOf(carried)).toEqual([
			[2, DEFINDEX.key],
			[1, DEFINDEX.refined],
			[1, DEFINDEX.reclaimed],
			[1, DEFINDEX.scrap],
			offers,
		]);
		expect(carried.bumpedAt).toBe(listing.bumpedAt);
		expect(await carryOverCurrencyWants(board.deps.catalog)).toBe(0);
	});
});

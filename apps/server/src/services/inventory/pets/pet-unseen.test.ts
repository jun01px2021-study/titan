// While players don't see pets yet (#1608) staff test them live: what staff
// are given, hatch, list and sell stays off the drops feed and the
// Marketplace lists. A normal item still shows there.
//
// Run: bun test src/services/inventory/pets/pet-unseen.test.ts
import { beforeEach, expect, test } from "bun:test";
import { PET_EGG_ITEM_TYPE, PETS_PUBLIC } from "@hype/contracts/pets";
import { ItemDropModel } from "@hype/db";

import { browseIndex } from "../../market/browse-index";
import { buyListing, createListing } from "../../market/listings";
import { marketPulse } from "../../market/pulse";
import { clearCache } from "../../stats/cache";
import {
	actor,
	giveCopy,
	makePlayer,
	makeStoreItem,
	type Oid,
	type Player,
	setupHistoryDb,
} from "../history-test-helpers";
import { grantItems } from "../items";
import { hatchEgg } from "./hatch";

setupHistoryDb();

let staff: Player;
let egg: Oid;
let hat: Oid;

beforeEach(async () => {
	staff = await makePlayer("staff", { credits: 100_000 });
	egg = (await makeStoreItem({ name: "Pet Egg", type: PET_EGG_ITEM_TYPE }))._id;
	hat = (await makeStoreItem())._id;
});

const feedRows = (itemId?: Oid) =>
	ItemDropModel.countDocuments({
		userId: staff.userId,
		...(itemId ? { itemId } : {}),
	});

/** Item ids of the grid, the "just listed" shelf and the ticker. */
async function marketIds() {
	clearCache();
	const [index, pulse] = await Promise.all([browseIndex(), marketPulse()]);
	return {
		grid: index.map(({ item }) => item.id),
		shelf: pulse.justListed.map(({ item }) => item.id),
		ticker: pulse.ticker.map(({ item }) => item.id),
	};
}

test("a grant and a hatch are on the drops feed only once pets are public", async () => {
	await grantItems(staff, egg, 1, undefined, { cause: { origin: "staff" } });
	expect(await feedRows(egg)).toBe(PETS_PUBLIC ? 1 : 0);
	const { id } = await giveCopy(staff, egg);
	const before = await feedRows();
	await hatchEgg(staff, id);
	expect((await feedRows()) - before).toBe(PETS_PUBLIC ? 1 : 0);
	await giveCopy(staff, hat);
	expect(await feedRows(hat)).toBe(1);
});

test("a listing and a sale are on the Marketplace lists only once pets are public", async () => {
	const buyer = await makePlayer("buyer", { credits: 100_000 });
	/** Lists one copy, checks the lists, and sells it. */
	const sell = async (itemId: Oid, seen: string[]) => {
		const { id } = await giveCopy(staff, itemId);
		const listing = await createListing(actor(staff), id, 500);
		expect(await marketIds()).toMatchObject({ grid: seen, shelf: seen });
		await buyListing(actor(buyer), listing.id);
	};
	const eggs = PETS_PUBLIC ? [String(egg)] : [];
	await sell(egg, eggs);
	await sell(hat, [String(hat)]);
	expect((await marketIds()).ticker).toEqual([String(hat), ...eggs]);
});

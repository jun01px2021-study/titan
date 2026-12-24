// What the other side sees of a pet before it changes hands (#1608): the exact
// pet in a trade offer and in a listing, no hidden genes, and nothing at all
// of a wrapped one.
//
// Run: bun test src/services/inventory/pets/pet-shown.test.ts
import { expect, test } from "bun:test";
import { petCopyView } from "@hype/contracts/pets/copy-view";
import type { PetGenes } from "@hype/contracts/pets/genes";
import { StoreItemModel } from "@hype/db";

import { createListing, listingsForItem } from "../../market/listings";
import { getOffer } from "../../market/trade-views";
import { wrapItem } from "../gift-wrap";
import { ensureGiftWrapItem, GIFT_WRAP_ID } from "../gift-wrap-item";
import {
	actor,
	giveCopy,
	makePlayer,
	sendTrade,
	setupHistoryDb,
} from "../history-test-helpers";
import { givePet, TEST_GENES, testPet } from "./testing";

setupHistoryDb();

/** Hidden colours may be worth something one day: nobody reads them. */
const genes: PetGenes = {
	...TEST_GENES,
	colour: { hidden: [3, 4], shown: 6 },
};
const FIELDS = { genes, name: "Rex", parents: [11, 12] };
const VIEW = petCopyView(testPet(FIELDS));

test("the partner of a trade offer sees the exact pet", async () => {
	const ann = await makePlayer("ann");
	const bob = await makePlayer("bob");
	const { id } = await givePet(ann, FIELDS);
	const offer = await getOffer(bob.userId, await sendTrade(ann, bob, [id]));
	expect(VIEW).toMatchObject({ level: 10, name: "Rex", parents: [11, 12] });
	expect(offer.sender.items[0]?.item?.pet).toEqual(VIEW);
	expect(JSON.stringify(offer)).not.toContain("genes");
});

test("each listing shows its own pet, also to a visitor", async () => {
	const ann = await makePlayer("ann");
	const rex = await givePet(ann, FIELDS);
	const plain = await givePet(ann);
	await createListing(actor(ann), rex.id, 500);
	await createListing(actor(ann), plain.id, 600);
	const { items } = await listingsForItem(rex.itemId);
	expect(items.map(({ item }) => item?.pet?.name)).toEqual(["Rex", ""]);
	expect(items[0]?.item?.pet).toEqual(VIEW);
	expect(JSON.stringify(items)).not.toContain("genes");
});

test("a wrapped pet tells the other side nothing of what it is", async () => {
	await ensureGiftWrapItem();
	const ann = await makePlayer("ann");
	const bob = await makePlayer("bob");
	const { id } = await givePet(ann, FIELDS);
	const paper = await StoreItemModel.findOne({
		legacyId: GIFT_WRAP_ID,
	}).orFail();
	await giveCopy(ann, paper._id);
	await wrapItem(ann, id);
	const offer = await getOffer(bob.userId, await sendTrade(ann, bob, [id]));
	expect(offer.sender.items[0]?.item?.pet ?? null).toBeNull();
	expect(JSON.stringify(offer)).not.toContain("Rex");
});

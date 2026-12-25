// Pet titles (#1949): a title sits on one pet and stays its owner's item, a
// pet wears one title, an earned title needs a pet that earned it, two requests
// at once leave one title, and what is traded away takes nothing along.
//
// Run: bun test src/services/inventory/pets/titles.test.ts
import { beforeEach, describe, expect, test } from "bun:test";
import { PET_ITEM_TYPE } from "@hype/contracts/pets";
import { PET_HOURS_TITLE_XP } from "@hype/contracts/pets/earned-titles";
import { PET_TITLE_ITEM_TYPE } from "@hype/contracts/pets/title-item";
import { InventoryItemModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { acceptOffer } from "../../market/trades";
import {
	actor,
	giveCopy,
	makePlayer,
	makeStoreItem,
	type Player,
	sendTrade,
	setupHistoryDb,
} from "../history-test-helpers";
import { earnedAtHatch } from "./first-mythic";
import { myPets, publicPet } from "./list";
import { givePet } from "./testing";
import { setPetTitle } from "./titles";

setupHistoryDb();

let ann: Player;
let bob: Player;

beforeEach(async () => {
	ann = await makePlayer("ann");
	bob = await makePlayer("bob");
});

/** Give `player` one title with these words. */
async function giveTitle(player: Player, words = "Bites Spies") {
	const item = await makeStoreItem({
		function: "FF4040",
		name: `Pet Title: ${words}`,
		type: PET_TITLE_ITEM_TYPE,
	});
	return (await giveCopy(player, item._id)).id;
}

const putOn = (owner: Player, petId: string, id: string) =>
	setPetTitle(owner, petId, { earned: null, id });

const earn = (
	owner: Player,
	petId: string,
	earned: "first-mythic" | "hours-100" | "level-10"
) => setPetTitle(owner, petId, { earned, id: null });

const takeOff = (owner: Player, petId: string) =>
	setPetTitle(owner, petId, { earned: null, id: null });

const row = (id: string) => InventoryItemModel.findById(id).lean();

/** The pet a title is on, or null. */
const petOf = async (title: string) => {
	const onPet = (await row(title))?.onPet;
	return onPet ? String(onPet) : null;
};

const wordsOf = async (petId: string) =>
	(await publicPet(petId))?.pet.title?.text ?? null;

const wrap = (id: string) =>
	InventoryItemModel.updateOne(
		{ _id: id },
		{ $set: { wrap: { at: new Date(), by: ann.userId } } }
	);

describe("a pet title", () => {
	test("goes on a pet, stays in the inventory and comes off", async () => {
		const pet = await givePet(ann);
		const title = await giveTitle(ann);
		const { title: worn } = await putOn(ann, pet.id, title);
		expect(worn).toEqual({
			colour: "FF4040",
			earned: null,
			id: title,
			text: "Bites Spies",
			unusual: null,
		});
		expect(String((await row(title))?.userId)).toBe(String(ann.userId));
		expect((await myPets(ann.userId, 1)).titles).toMatchObject([
			{ id: title, onPet: pet.id, text: "Bites Spies" },
		]);
		expect(await wordsOf(pet.id)).toBe("Bites Spies");

		expect((await takeOff(ann, pet.id)).title).toBeNull();
		expect(await petOf(title)).toBeNull();
		expect(await wordsOf(pet.id)).toBeNull();
	});

	test("moves from one pet to another", async () => {
		const first = await givePet(ann);
		const second = await givePet(ann);
		const title = await giveTitle(ann);
		await putOn(ann, first.id, title);
		await putOn(ann, second.id, title);
		expect(await wordsOf(first.id)).toBeNull();
		expect(await wordsOf(second.id)).toBe("Bites Spies");
	});

	test("takes the place of the title that was there", async () => {
		const pet = await givePet(ann);
		const old = await giveTitle(ann, "Old Words");
		const title = await giveTitle(ann, "New Words");
		await putOn(ann, pet.id, old);
		expect((await putOn(ann, pet.id, title)).title?.text).toBe("New Words");
		expect(await petOf(old)).toBeNull();
	});

	test("keeps its effect, and the pet shows it", async () => {
		const pet = await givePet(ann);
		const title = await giveTitle(ann);
		await InventoryItemModel.updateOne(
			{ _id: title },
			{ $set: { unusual: 13 } }
		);
		const { title: worn } = await putOn(ann, pet.id, title);
		expect(worn?.unusual).toEqual({ id: 13, name: "Burning Flames" });
	});

	test("is refused when it is another item, not theirs or wrapped", async () => {
		const pet = await givePet(ann);
		const hat = await makeStoreItem({ type: "Trail" });
		const trail = await giveCopy(ann, hat._id);
		await expect(putOn(ann, pet.id, trail.id)).rejects.toMatchObject({
			code: "NOT_A_PET_TITLE",
		});
		const theirs = await giveTitle(bob);
		await expect(putOn(ann, pet.id, theirs)).rejects.toMatchObject({
			code: "ITEM_NOT_FOUND",
		});
		const mine = await giveTitle(ann, "Mine");
		await expect(putOn(bob, pet.id, mine)).rejects.toMatchObject({
			code: "ITEM_NOT_FOUND",
		});
		await wrap(mine);
		await expect(putOn(ann, pet.id, mine)).rejects.toMatchObject({
			code: "ITEM_WRAPPED",
		});
		expect(await wordsOf(pet.id)).toBeNull();
	});
});

describe("two requests at once", () => {
	test("with two titles leave one on the pet", async () => {
		const pet = await givePet(ann);
		const titles = [await giveTitle(ann, "One"), await giveTitle(ann, "Two")];
		await Promise.allSettled(titles.map((id) => putOn(ann, pet.id, id)));
		const on = await InventoryItemModel.find({
			onPet: { $exists: true },
			userId: ann.userId,
		}).lean();
		expect(on).toHaveLength(1);
		expect(titles).toContain(String(on[0]?._id));
	});

	test("with an item and an earned title leave one of them", async () => {
		const pet = await givePet(ann);
		const title = await giveTitle(ann);
		await Promise.allSettled([
			putOn(ann, pet.id, title),
			earn(ann, pet.id, "level-10"),
		]);
		const item = (await petOf(title)) !== null;
		const earned = Boolean((await row(pet.id))?.pet?.title);
		expect([item, earned].filter(Boolean)).toHaveLength(1);
	});

	test("the same one twice is the same as once", async () => {
		const pet = await givePet(ann);
		const title = await giveTitle(ann);
		await putOn(ann, pet.id, title);
		await putOn(ann, pet.id, title);
		expect(await petOf(title)).toBe(pet.id);
		expect(await wordsOf(pet.id)).toBe("Bites Spies");
	});
});

describe("an earned title", () => {
	test("replaces an item and is replaced by one", async () => {
		const pet = await givePet(ann);
		const title = await giveTitle(ann);
		await putOn(ann, pet.id, title);
		expect((await earn(ann, pet.id, "level-10")).title).toMatchObject({
			earned: "level-10",
			id: null,
			text: "Top Of The Class",
		});
		expect(await petOf(title)).toBeNull();
		expect((await putOn(ann, pet.id, title)).title?.id).toBe(title);
		expect((await row(pet.id))?.pet?.title).toBeUndefined();
	});

	test("is refused while the pet has not earned it", async () => {
		const pet = await givePet(ann, { xp: PET_HOURS_TITLE_XP - 1 });
		await expect(earn(ann, pet.id, "hours-100")).rejects.toMatchObject({
			code: "TITLE_NOT_EARNED",
		});
		await expect(earn(ann, pet.id, "first-mythic")).rejects.toMatchObject({
			code: "TITLE_NOT_EARNED",
		});
		const old = await givePet(ann, { xp: PET_HOURS_TITLE_XP });
		const { earnedTitles, title } = await earn(ann, old.id, "hours-100");
		expect(earnedTitles).toEqual(["level-10", "hours-100"]);
		expect(title?.text).toBe("Friends Since Respawn");
	});

	test("goes along when the pet is traded", async () => {
		const pet = await givePet(ann);
		await earn(ann, pet.id, "level-10");
		await acceptOffer(actor(bob), await sendTrade(ann, bob, [pet.id]));
		const [theirs] = (await myPets(bob.userId, 1)).pets;
		expect(theirs?.title?.text).toBe("Top Of The Class");
	});

	test("of the first Mythic pet is given once to a player", async () => {
		const at = (player: Player, rarity: "Epic" | "Mythic") =>
			withTransaction((session) =>
				earnedAtHatch(player.userId, rarity, session)
			);
		expect(await at(ann, "Epic")).toEqual({});
		expect(await at(ann, "Mythic")).toEqual({ earned: ["first-mythic"] });
		const mythic = await makeStoreItem({
			name: "Mythic Seal",
			quality: "Mythic",
			type: PET_ITEM_TYPE,
		});
		await giveCopy(ann, mythic._id);
		expect(await at(ann, "Mythic")).toEqual({});
		expect(await at(bob, "Mythic")).toEqual({ earned: ["first-mythic"] });
	});
});

describe("a trade", () => {
	test("of the pet leaves the title with its owner", async () => {
		const pet = await givePet(ann);
		const title = await giveTitle(ann);
		await putOn(ann, pet.id, title);
		await acceptOffer(actor(bob), await sendTrade(ann, bob, [pet.id]));
		expect(await petOf(title)).toBeNull();
		expect(String((await row(title))?.userId)).toBe(String(ann.userId));
		const [theirs] = (await myPets(bob.userId, 1)).pets;
		expect(theirs?.title).toBeNull();
	});

	test("of the title takes it off the pet", async () => {
		const pet = await givePet(ann);
		const title = await giveTitle(ann);
		await putOn(ann, pet.id, title);
		await acceptOffer(actor(bob), await sendTrade(ann, bob, [title]));
		expect(await wordsOf(pet.id)).toBeNull();
		expect((await myPets(bob.userId, 1)).titles).toMatchObject([
			{ onPet: null, text: "Bites Spies" },
		]);
	});
});

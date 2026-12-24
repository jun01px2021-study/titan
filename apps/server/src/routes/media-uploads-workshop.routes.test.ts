// A picture in a Workshop look (#1630) stays for everyone who holds a copy
// when its maker removes the picture or deletes their account; staff can still
// remove it, and then it is gone for everyone. A look that staff can still
// accept keeps its picture too, until its maker takes it back.
import { describe, expect, test } from "bun:test";

import { idOfPiece } from "@hype/contracts/flair-piece";
import { PIECE_START } from "@hype/contracts/flair-piece-options";
import { MEDIA_UPLOAD_ERROR_CODES as CODES } from "@hype/contracts/media-uploads";
import { SITE_ITEM_TYPE, siteItemFunction } from "@hype/contracts/site-items";

import {
	db,
	expectError,
	keyOf,
	makeUser,
	objects,
	registerMediaUploadSuite,
	remove,
	type SessionUser,
	uploaded,
} from "../services/media/testing/kit";
import { png } from "../services/page-background/testing/pictures";

const { eraseAccount } = await import("../services/core/account-data/delete");

registerMediaUploadSuite();

const plateWith = (upload: string) =>
	siteItemFunction({
		id: idOfPiece(
			{ ...PIECE_START.nameplate, picture: { upload, x: 50, y: 50, zoom: 1 } },
			true
		),
		source: "flair",
	});

const frameWith = (upload: string) =>
	siteItemFunction({
		id: idOfPiece(
			{ ...PIECE_START.frame, picture: { size: 120, upload } },
			true
		),
		source: "flair",
	});

const submitted = (
	maker: SessionUser,
	itemFunction: string,
	result: "accepted" | "closed" | "pending"
) =>
	db.WorkshopSubmissionModel.create({
		itemFunction,
		itemName: "Nameplate: Quokka",
		itemType: SITE_ITEM_TYPE,
		result,
		steamId: maker.steamId,
		title: "Quokka",
		type: "Item",
		userId: maker.id,
	});

/** A player's picture in a look that staff accepted. */
async function acceptedLook(functionWith = plateWith) {
	const maker = await makeUser();
	const picture = await uploaded(maker, png(900, 300));
	const itemFunction = functionWith(picture.id);
	await submitted(maker, itemFunction, "accepted");
	const item = await db.StoreItemModel.create({
		function: itemFunction,
		name: "Nameplate: Quokka",
		type: SITE_ITEM_TYPE,
	});
	return { item, itemFunction, key: keyOf(picture), maker, picture };
}

const removedAt = async (key: string) =>
	(await db.MediaUploadModel.findOne({ key }).lean())?.removedAt;

describe("the picture of an accepted look", () => {
	test("its maker cannot remove it: 409, the picture stays", async () => {
		for (const functionWith of [plateWith, frameWith]) {
			// biome-ignore lint/performance/noAwaitInLoops: one kind after another
			const { key, maker, picture } = await acceptedLook(functionWith);
			await expectError(await remove(maker, picture.id), 409, CODES.inWorkshop);
			expect(objects.has(key)).toBe(true);
			expect(await removedAt(key)).toBeUndefined();
		}
	});

	test("it stays when its maker deletes their account", async () => {
		const { item, itemFunction, key, maker, picture } = await acceptedLook();
		// The same picture in a design of their own and as their avatar: both go
		// with the account and would take the file with them.
		await db.LookPieceModel.collection.insertOne({
			piece: idOfPiece(
				{
					...PIECE_START.nameplate,
					picture: { upload: picture.id, x: 50, y: 50, zoom: 1 },
				},
				false
			),
			userId: new db.mongoose.Types.ObjectId(maker.id),
		});
		await db.ProfileModel.updateOne(
			{ steamId: maker.steamId },
			{ $set: { avatarChoice: { kind: "loadout", upload: picture.id } } }
		);
		const tally = await eraseAccount({
			steamId: maker.steamId,
			userId: new db.mongoose.Types.ObjectId(maker.id),
		});
		expect(tally.failed).toEqual([]);
		expect(await db.UserModel.findById(maker.id).lean()).toBeNull();
		expect(objects.has(key)).toBe(true);
		expect(await removedAt(key)).toBeUndefined();
		const kept = await db.StoreItemModel.findById(item._id).lean();
		expect(kept?.function).toBe(itemFunction);
	}, 60_000);

	test("staff can remove it, and it is gone for every copy", async () => {
		const { key, picture } = await acceptedLook();
		const mod = await makeUser("mod");
		expect((await remove(mod, picture.id)).status).toBe(200);
		expect(objects.has(key)).toBe(false);
		expect(await removedAt(key)).toBeInstanceOf(Date);
	});

	test("staff can remove it after its maker left", async () => {
		const { key, maker, picture } = await acceptedLook();
		await eraseAccount({
			steamId: maker.steamId,
			userId: new db.mongoose.Types.ObjectId(maker.id),
		});
		const mod = await makeUser("mod");
		expect((await remove(mod, picture.id)).status).toBe(200);
		expect(objects.has(key)).toBe(false);
	}, 60_000);
});

describe("the picture of a look staff have not accepted", () => {
	test("it stays while the look waits, and can go once it is taken back", async () => {
		const maker = await makeUser();
		const picture = await uploaded(maker, png(900, 300));
		const sent = await submitted(maker, plateWith(picture.id), "pending");
		await expectError(await remove(maker, picture.id), 409, CODES.inWorkshop);
		expect(objects.has(keyOf(picture))).toBe(true);
		await db.WorkshopSubmissionModel.updateOne(
			{ _id: sent._id },
			{ $set: { result: "closed" } }
		);
		expect((await remove(maker, picture.id)).status).toBe(200);
		expect(objects.has(keyOf(picture))).toBe(false);
	});
});

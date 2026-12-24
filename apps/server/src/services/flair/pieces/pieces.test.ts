// The nameplates, avatar frames and name styles players designed (#1630): the
// five a Titan+ member keeps and wears, and the ones from the Workshop, worn
// while a copy is held. Pictures: src/routes/flair-pieces.routes.test.ts.
import { describe, expect, test } from "bun:test";
import {
	type FlairPiece,
	idOfPiece,
	pieceOfId,
} from "@hype/contracts/flair-piece";
import { finishPiece, PIECE_START } from "@hype/contracts/flair-piece-options";
import { SITE_ITEM_TYPE, siteItemFunction } from "@hype/contracts/site-items";
import { OWN_THEME_ID } from "@hype/contracts/theme-look";
import {
	FlairUnlockModel,
	InventoryItemModel,
	LookPieceModel,
	ProfileModel,
} from "@hype/db";

import {
	makeItem,
	makeUser,
	profileOf,
	race,
	setupTestDb,
} from "../../commerce/test-helpers";
import { loadProfileCards } from "../../core/user-cards";
import { equipFlair, equipFlairSet, getMyFlair } from "../flair";
import { takeOffLostLook } from "../lost-look";
import { createDesign, saveDesign, wearDesign } from "../own-theme/designs";
import { erasePieces } from "./pictures";
import {
	createPiece,
	deletePiece,
	listPieces,
	type PieceOwner,
	savePiece,
	wearPiece,
} from "./pieces";

setupTestDb("look-pieces");

const DAY_MS = 86_400_000;
const NAME = "Sunrise";
const PLATE = idOfPiece(PIECE_START.nameplate, false);
const DOTS = idOfPiece({ ...PIECE_START.nameplate, pattern: "dots" }, false);
const FRAME = idOfPiece(PIECE_START.frame, false);
const NAME_STYLE = idOfPiece(PIECE_START.nameStyle, false);
const MADE_PLATE = idOfPiece(PIECE_START.nameplate, true);

async function member(owned: string[] = []): Promise<PieceOwner> {
	const plusUntil = new Date(Date.now() + 30 * DAY_MS);
	const userId = await makeUser({}, { plusUntil });
	const steamId = (await profileOf(userId))?.steamId ?? "";
	await FlairUnlockModel.insertMany(
		owned.map((itemId) => ({ itemId, steamId }))
	);
	return { plusUntil, steamId, userId };
}

async function kept(owner: PieceOwner, piece = PLATE): Promise<string> {
	return (await createPiece(owner, { name: NAME, piece })).piece.id;
}

async function worn(owner: PieceOwner, piece = PLATE): Promise<string> {
	const id = await kept(owner, piece);
	await wearPiece(owner, id);
	return id;
}

const shown = async ({ steamId }: PieceOwner) =>
	(await loadProfileCards([steamId], { by: "steamId" })).get(steamId)?.flair;

const stored = async ({ userId }: PieceOwner) =>
	(await profileOf(userId))?.flair;

async function endPlus(owner: PieceOwner): Promise<PieceOwner> {
	const plusUntil = new Date(Date.now() - DAY_MS);
	await ProfileModel.updateOne({ userId: owner.userId }, { plusUntil });
	return { ...owner, plusUntil };
}

/** Wears an own theme of a drawn scene without any pieces. */
async function wearOwnTheme(owner: PieceOwner): Promise<void> {
	const colours = {
		button: "#ffc46b",
		card: "#1d2230",
		page: "#10131c",
		text: "#f2f4fa",
	};
	const body = {
		look: {
			day: {
				button: "#7a4300",
				card: "#ffffff",
				page: "#f4efe4",
				text: "#221a10",
			},
			motion: "none" as const,
			night: colours,
			pieces: {},
			scene: { id: "2fort", kind: "ready" as const },
		},
		name: NAME,
	};
	const { id } = await createDesign(owner, body);
	await saveDesign(owner, id, body);
	await wearDesign(owner, id);
}

describe("saved designs", () => {
	test("keep their look and name, and a save changes both", async () => {
		const owner = await member();
		const made = await createPiece(owner, { name: NAME, piece: PLATE });
		expect(made).toMatchObject({
			fixed: false,
			piece: { kind: "nameplate", name: NAME, piece: PLATE },
		});
		await savePiece(owner, made.piece.id, { name: "Dots", piece: DOTS });
		expect(await listPieces(owner)).toMatchObject({
			limit: 5,
			pieces: [{ id: made.piece.id, name: "Dots", piece: DOTS }],
			plus: true,
			worn: [],
		});
	});

	test("a name that cannot be read is corrected, and says so", async () => {
		const sent: FlairPiece = {
			...PIECE_START.nameStyle,
			day: ["#ffffff"],
			night: ["#000000"],
		};
		const { fixed, piece } = await createPiece(await member(), {
			name: NAME,
			piece: idOfPiece(sent, false),
		});
		expect(fixed).toBe(true);
		expect(pieceOfId(piece.piece)).toEqual(finishPiece(sent));
	});

	test("five at most, also when they are made at once", async () => {
		const owner = await member();
		const { failed, ok } = await race(7, () => kept(owner));
		expect(ok).toHaveLength(5);
		for (const error of failed) {
			expect(error).toMatchObject({ code: "LOOK_PIECE_LIMIT", status: 409 });
		}
		await deletePiece(owner, ok[2] ?? "");
		await kept(owner, FRAME);
		const { pieces } = await listPieces(owner);
		expect(pieces).toHaveLength(5);
		expect(pieces.filter(({ kind }) => kind === "frame")).toHaveLength(1);
	});

	test("belong to one player", async () => {
		const [owner, other] = [await member(), await member()];
		const id = await kept(owner);
		for (const attempt of [
			() => savePiece(other, id, { name: "Mine", piece: DOTS }),
			() => wearPiece(other, id),
			() => deletePiece(other, id),
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one refusal at a time
			await expect(attempt()).rejects.toMatchObject({
				code: "LOOK_PIECE_NOT_FOUND",
				status: 404,
			});
		}
		expect((await listPieces(owner)).pieces[0]?.name).toBe(NAME);
	});

	test("stay the kind they were made as", async () => {
		const owner = await member();
		const id = await kept(owner);
		await expect(
			savePiece(owner, id, { name: "Frame", piece: FRAME })
		).rejects.toMatchObject({ code: "LOOK_PIECE_WRONG_KIND", status: 400 });
		expect((await listPieces(owner)).pieces[0]).toMatchObject({
			name: NAME,
			piece: PLATE,
		});
	});

	test("deleting the account removes them", async () => {
		const owner = await member();
		await kept(owner);
		await kept(owner, FRAME);
		expect(await erasePieces(owner.userId)).toBe(2);
		expect(await LookPieceModel.countDocuments({ userId: owner.userId })).toBe(
			0
		);
	});
});

describe("worn", () => {
	test("all three kinds at once, and a save changes them at once", async () => {
		const owner = await member();
		const id = await worn(owner);
		const frame = await worn(owner, FRAME);
		const nameStyle = await worn(owner, NAME_STYLE);
		const rest = { frame: FRAME, nameStyle: NAME_STYLE };
		expect(await shown(owner)).toEqual({ ...rest, nameplate: PLATE });
		expect((await listPieces(owner)).worn).toEqual([id, frame, nameStyle]);
		await savePiece(owner, id, { name: NAME, piece: DOTS });
		expect(await shown(owner)).toEqual({ ...rest, nameplate: DOTS });
		await equipFlair(owner.steamId, "nameplate", null);
		expect(await shown(owner)).toEqual(rest);
		// Off is off: a later save does not put it back on.
		await savePiece(owner, id, { name: NAME, piece: PLATE });
		expect(await shown(owner)).toEqual(rest);
	});

	test("deleting takes it off, unless another design is the same look", async () => {
		const owner = await member();
		const id = await worn(owner);
		const twin = await kept(owner);
		await deletePiece(owner, id);
		expect(await shown(owner)).toEqual({ nameplate: PLATE });
		await deletePiece(owner, twin);
		expect(await shown(owner)).toBeNull();
	});

	test("an own design never goes on as an item", async () => {
		const owner = await member(["frame-ring"]);
		await kept(owner);
		const refused = { code: "FLAIR_NOT_OWNED", status: 403 };
		await expect(
			equipFlair(owner.steamId, "nameplate", PLATE)
		).rejects.toMatchObject(refused);
		await expect(
			equipFlairSet(owner.steamId, ["frame-ring", PLATE], true)
		).rejects.toMatchObject(refused);
		expect(await stored(owner)).toBeUndefined();
	});

	test("stops showing when Titan+ ends, and is back on renewal", async () => {
		const owner = await member(["hat-party"]);
		await equipFlair(owner.steamId, "hat", "hat-party");
		const id = await worn(owner);
		const ended = await endPlus(owner);
		expect(await shown(owner)).toEqual({ hat: "hat-party" });
		expect((await getMyFlair(owner.steamId)).equipped).toEqual({
			hat: "hat-party",
		});
		expect(await listPieces(ended)).toMatchObject({ plus: false, worn: [id] });
		const body = { name: NAME, piece: DOTS };
		for (const attempt of [
			() => createPiece(ended, body),
			() => savePiece(ended, id, body),
			() => wearPiece(ended, id),
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one refusal at a time
			await expect(attempt()).rejects.toMatchObject({
				code: "PLUS_REQUIRED",
				status: 403,
			});
		}
		await ProfileModel.updateOne(
			{ userId: owner.userId },
			{ plusUntil: owner.plusUntil }
		);
		expect(await shown(owner)).toEqual({ hat: "hat-party", nameplate: PLATE });
		await deletePiece(await endPlus(owner), id);
		expect(await shown(owner)).toEqual({ hat: "hat-party" });
	});

	test("goes on top of the member's own theme", async () => {
		const owner = await member();
		await wearOwnTheme(owner);
		await worn(owner);
		expect(await shown(owner)).toMatchObject({
			nameplate: PLATE,
			theme: OWN_THEME_ID,
			themeOver: ["nameplate"],
		});
		// Off again, the theme's own nameplate would show.
		await equipFlair(owner.steamId, "nameplate", null);
		expect((await shown(owner))?.themeOver).toBeUndefined();
	});

	test("goes next to a theme of the shop", async () => {
		const owner = await member(["theme-mvm"]);
		await equipFlair(owner.steamId, "theme", "theme-mvm");
		await worn(owner, FRAME);
		expect(await shown(owner)).toEqual({ frame: FRAME, theme: "theme-mvm" });
	});
});

describe("from the Workshop", () => {
	/** The item an accepted nameplate became, and a copy of it. */
	async function holding(owner: PieceOwner) {
		const itemId = await makeItem({
			function: siteItemFunction({ id: MADE_PLATE, source: "flair" }),
			name: "Quokka #FF0000Sunrise",
			quality: "Epic",
			type: SITE_ITEM_TYPE,
		});
		return await InventoryItemModel.create({
			itemId,
			quantity: 1,
			steamId: owner.steamId,
			userId: owner.userId,
		});
	}

	test("is worn while a copy is held, Titan+ or not", async () => {
		const owner = await endPlus(await member());
		await expect(
			equipFlair(owner.steamId, "nameplate", MADE_PLATE)
		).rejects.toMatchObject({ code: "FLAIR_NOT_OWNED", status: 403 });
		const copy = await holding(owner);
		const mine = await getMyFlair(owner.steamId);
		expect(mine.owned).toContain(MADE_PLATE);
		expect(mine.items.find(({ id }) => id === MADE_PLATE)).toMatchObject({
			kind: "nameplate",
			name: "Quokka Sunrise",
			priceCents: null,
			quality: "Epic",
		});
		await equipFlair(owner.steamId, "nameplate", MADE_PLATE);
		expect(await shown(owner)).toEqual({ nameplate: MADE_PLATE });
		expect(await takeOffLostLook(owner.userId)).toBe(0);
		await InventoryItemModel.deleteOne({ _id: copy._id });
		expect(await takeOffLostLook(owner.userId)).toBe(1);
		expect(await shown(owner)).toBeNull();
	});

	test("another player's copy does not count", async () => {
		await holding(await member());
		const { steamId } = await member();
		await expect(
			equipFlair(steamId, "nameplate", MADE_PLATE)
		).rejects.toMatchObject({ code: "FLAIR_NOT_OWNED" });
		expect((await getMyFlair(steamId)).owned).not.toContain(MADE_PLATE);
	});
});

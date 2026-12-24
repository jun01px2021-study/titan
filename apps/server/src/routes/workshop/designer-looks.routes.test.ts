// HTTP tests of the nameplates, avatar frames and name styles sent from the Item
// Designer (#1630): the item each becomes, and what is refused. Their pictures
// are checked like those of a saved design (../flair-pieces.routes.test.ts).
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { idOfPiece, pieceOfId } from "@hype/contracts/flair-piece";
import { finishPiece, PIECE_START } from "@hype/contracts/flair-piece-options";
import { SITE_ITEM_TYPE, siteItemFunction } from "@hype/contracts/site-items";

import { clearTestDatabase } from "../../testing/db";
import {
	call,
	db,
	designed,
	detailOf,
	formEdit,
	makeUser,
	submitDesign,
	type TestUser,
} from "../../testing/workshop-designer";

const { mongoose } = db;

const PLATE = idOfPiece(PIECE_START.nameplate, true);

let author: TestUser;

beforeAll(async () => {
	await mongoose.connection.asPromise();
	author = await makeUser();
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
}, 60_000);

const submit = (designer: Record<string, unknown>) =>
	submitDesign(author, designed(designer));

const functionOf = (id: string) => siteItemFunction({ id, source: "flair" });

describe("looks for the website", () => {
	for (const [kind, piece] of [
		["nameplate", PIECE_START.nameplate],
		["avatar-frame", PIECE_START.frame],
		["name-style", PIECE_START.nameStyle],
	] as const) {
		test(`${kind}: a Site Look whose function is the design, without Titan+`, async () => {
			const look = idOfPiece(piece, true);
			const created = await submit({ kind, look });
			expect(created.status).toBe(201);
			const { design, submission } = await detailOf(created.body.id);
			expect(submission).toMatchObject({
				itemFunction: functionOf(look),
				itemType: SITE_ITEM_TYPE,
			});
			expect(design).toMatchObject({ kind, look });
		});
	}

	test("a name that cannot be read is corrected", async () => {
		const sent = { ...PIECE_START.nameStyle, day: ["#ffffff"] };
		const created = await submit({
			kind: "name-style",
			look: idOfPiece(sent, true),
		});
		const { design } = await detailOf(created.body.id);
		expect(pieceOfId(design?.look)).toEqual(finishPiece(sent));
	});

	test("the look must be there, and of the kind that is sent", async () => {
		for (const designer of [
			{ kind: "nameplate" },
			{ kind: "nameplate", look: "Burning" },
			{ kind: "avatar-frame", look: PLATE },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one refusal at a time
			const res = await submit(designer);
			expect([res.status, res.code]).toEqual([422, "DESIGN_LOOK_REQUIRED"]);
		}
	});

	test("a design of a player's own, or no design at all, is no item", async () => {
		for (const look of [
			idOfPiece(PIECE_START.nameplate, false),
			"plate-made:1.nonsense",
			"plate-theme-titan",
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one refusal at a time
			const res = await submit({ kind: "nameplate", look });
			expect([res.status, res.code]).toEqual([400, "VALIDATION_ERROR"]);
		}
	});

	test("an edit keeps the design", async () => {
		const { id } = (await submit({ kind: "nameplate", look: PLATE })).body;
		const edited = await call(
			"PATCH",
			`/submissions/${id}`,
			author,
			formEdit()
		);
		expect(edited.status).toBe(200);
		const { design, submission } = await detailOf(id);
		expect(submission).toMatchObject({
			itemFunction: functionOf(PLATE),
			itemName: "Renamed",
			itemType: SITE_ITEM_TYPE,
		});
		expect(design).toMatchObject({ kind: "nameplate", look: PLATE });
	});
});

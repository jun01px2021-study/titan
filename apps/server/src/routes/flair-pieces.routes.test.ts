// /api/flair/pieces over HTTP (#1630): sign-in, bodies, the player's own picture
// in a nameplate or avatar frame, and a visitor's report of one.
import { describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { reportDetailSchema } from "@hype/contracts/admin-reports";
import { idOfPiece } from "@hype/contracts/flair-piece";
import { PIECE_START } from "@hype/contracts/flair-piece-options";
import {
	lookPieceDeletedSchema,
	lookPieceSavedSchema,
	lookPiecesSchema,
	lookPieceWornSchema,
} from "@hype/contracts/look-pieces";

import {
	app,
	db,
	expectError,
	makeUser,
	ORIGIN,
	objects,
	registerMediaUploadSuite,
	remove,
	type SessionUser,
	uploaded,
} from "../services/media/testing/kit";
import { png } from "../services/page-background/testing/pictures";

registerMediaUploadSuite();

const DAY_MS = 86_400_000;
const NAME = "Sunrise";
const PLATE = idOfPiece(PIECE_START.nameplate, false);
const FRAME = idOfPiece(PIECE_START.frame, false);

/** A nameplate that shows the player's upload. */
const picturePlate = (upload: string) =>
	idOfPiece(
		{
			...PIECE_START.nameplate,
			picture: { upload, x: 50, y: 50, zoom: 1 },
		},
		false
	);

const pictureFrame = (upload: string) =>
	idOfPiece({ ...PIECE_START.frame, picture: { size: 120, upload } }, false);

const request = (
	user: SessionUser | null,
	method: string,
	path: string,
	body?: unknown
): Promise<Response> =>
	Promise.resolve(
		app.request(`/api${path}`, {
			body: body === undefined ? undefined : JSON.stringify(body),
			headers: {
				"content-type": "application/json",
				"idempotency-key": randomUUID(),
				origin: ORIGIN,
				...(user && { cookie: user.cookie }),
			},
			method,
		})
	);

const pieces = (
	user: SessionUser | null,
	method: string,
	path = "",
	body?: unknown
) => request(user, method, `/flair/pieces${path}`, body);

const create = (user: SessionUser, piece: string) =>
	pieces(user, "POST", "", { name: NAME, piece });

async function member(): Promise<SessionUser> {
	const user = await makeUser();
	await db.ProfileModel.updateOne(
		{ userId: user.id },
		{ plusUntil: new Date(Date.now() + 30 * DAY_MS) }
	);
	return user;
}

async function kept(user: SessionUser, piece: string): Promise<string> {
	const res = await create(user, piece);
	expect(res.status).toBe(201);
	return lookPieceSavedSchema.parse(await res.json()).piece.id;
}

async function worn(user: SessionUser, piece: string): Promise<string> {
	const id = await kept(user, piece);
	const res = await pieces(user, "POST", `/${id}/wear`);
	expect(res.status).toBe(200);
	lookPieceWornSchema.parse(await res.json());
	return id;
}

const listed = async (user: SessionUser) =>
	lookPiecesSchema.parse(await (await pieces(user, "GET")).json());

const report = (visitor: SessionUser, targetId: string) =>
	request(visitor, "POST", "/support/reports", {
		reason: "Not a picture for a profile",
		targetId,
		type: "profile_look",
	});

describe("/api/flair/pieces", () => {
	test("needs a sign-in, and Titan+ to keep one", async () => {
		expect((await pieces(null, "GET")).status).toBe(401);
		const user = await makeUser();
		expect(await listed(user)).toEqual({
			limit: 5,
			pieces: [],
			plus: false,
			worn: [],
		});
		await expectError(await create(user, PLATE), 403, "PLUS_REQUIRED");
	});

	test("keeps, changes, wears and deletes a design", async () => {
		const user = await member();
		const id = await worn(user, PLATE);
		expect(await listed(user)).toMatchObject({
			pieces: [{ id, kind: "nameplate", name: NAME, piece: PLATE }],
			plus: true,
			worn: [id],
		});
		const changed = await pieces(user, "PUT", `/${id}`, {
			name: "Dusk",
			piece: PLATE,
		});
		expect(lookPieceSavedSchema.parse(await changed.json()).piece.name).toBe(
			"Dusk"
		);
		const gone = await pieces(user, "DELETE", `/${id}`);
		lookPieceDeletedSchema.parse(await gone.json());
		expect(await listed(user)).toMatchObject({ pieces: [], worn: [] });
		await expectError(
			await pieces(user, "DELETE", `/${id}`),
			404,
			"LOOK_PIECE_NOT_FOUND"
		);
	});

	test("refuses a body that is no design of one's own", async () => {
		const user = await member();
		for (const body of [
			{ name: "", piece: PLATE },
			{ name: NAME, piece: "plate-own:1.nonsense" },
			{ name: NAME, piece: idOfPiece(PIECE_START.nameplate, true) },
			{ name: NAME, piece: "frame-ring" },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one refusal at a time
			const res = await pieces(user, "POST", "", body);
			await expectError(res, 400, "VALIDATION_ERROR");
		}
	});

	test("a font and an effect are ones we offer", async () => {
		const user = await member();
		const [rain, unknown] = ["rain", "lava"].map((id) =>
			idOfPiece(
				{
					...PIECE_START.nameplate,
					motion: { amount: 50, direction: 0, id, size: 100, speed: 100 },
				},
				false
			)
		);
		await kept(user, rain ?? "");
		const font = idOfPiece(
			{ ...PIECE_START.nameStyle, font: "papyrus" },
			false
		);
		for (const piece of [unknown ?? "", font]) {
			// biome-ignore lint/performance/noAwaitInLoops: one refusal at a time
			const res = await create(user, piece);
			await expectError(res, 400, "LOOK_PIECE_NOT_OFFERED");
		}
	});

	test("a picture is the player's own upload and wide enough", async () => {
		const [user, other] = [await member(), await member()];
		const theirs = await uploaded(other, png(900, 300));
		const small = await uploaded(user, png(300, 300));
		await expectError(
			await create(user, picturePlate(theirs.id)),
			404,
			"LOOK_PICTURE_NOT_FOUND"
		);
		await expectError(
			await create(user, picturePlate(small.id)),
			400,
			"LOOK_PICTURE_TOO_SMALL"
		);
		// Wide enough for an avatar frame.
		await kept(user, pictureFrame(small.id));
	});

	test("a picture leaves storage with the last design that shows it", async () => {
		const user = await member();
		const [first, second] = [
			await uploaded(user, png(900, 300)),
			await uploaded(user, png(900, 400)),
		];
		const plate = await kept(user, picturePlate(first.id));
		const frame = await kept(user, pictureFrame(first.id));
		await pieces(user, "PUT", `/${plate}`, {
			name: NAME,
			piece: picturePlate(second.id),
		});
		expect(objects.size).toBe(2);
		await pieces(user, "DELETE", `/${frame}`);
		expect([...objects.keys()]).toEqual([`uploads/${second.id}.webp`]);
		await pieces(user, "DELETE", `/${plate}`);
		expect(objects.size).toBe(0);
	});
});

describe("reports", () => {
	test("a visitor reports a worn picture, and staff remove it", async () => {
		const [user, visitor, staff] = [
			await member(),
			await makeUser(),
			await makeUser("admin"),
		];
		const { id: upload, url } = await uploaded(user, png(900, 300));
		const id = await worn(user, picturePlate(upload));
		expect((await report(visitor, user.steamId)).status).toBe(201);
		const filed = await db.PlayerReportModel.findOne({
			"ref.id": user.steamId,
			"ref.type": "profile_look",
		}).lean<Record<string, unknown>>();
		expect(JSON.stringify(filed)).toContain(url);
		const opened = await request(
			staff,
			"GET",
			`/support/admin/reports/${String(filed?.number)}`
		);
		const { content } = reportDetailSchema.parse(await opened.json());
		expect(content?.item).toMatchObject({ status: "Worn now", title: NAME });

		expect((await remove(staff, upload)).status).toBe(200);
		// The design stays on; it draws nothing in place of the picture.
		expect((await listed(user)).worn).toEqual([id]);
	});

	test("nothing to report without a picture that shows", async () => {
		const [user, visitor] = [await member(), await makeUser()];
		await worn(user, FRAME);
		const { id: upload } = await uploaded(user, png(900, 300));
		await kept(user, picturePlate(upload));
		await expectError(await report(visitor, user.steamId), 404, "NOT_FOUND");
	});
});

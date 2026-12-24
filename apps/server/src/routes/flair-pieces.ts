// Work package: flair. The nameplates, avatar frames and name styles a player
// designed for themselves (#1630), mounted at /api/flair/pieces by ./flair.ts.
// Bodies and the list of paths: @hype/contracts/look-pieces. Pictures are
// uploaded with POST /api/media/uploads first; a design names one by its id.
import {
	LOOK_PIECE_ERROR_CODES as CODES,
	lookPieceBodySchema,
	lookPieceDeletedSchema,
	lookPieceSavedSchema,
	lookPiecesSchema,
	lookPieceWornSchema,
} from "@hype/contracts/look-pieces";
import { type Context, Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	currentProfile,
	objectId,
	rateLimit,
	requireUser,
	validate,
} from "../lib/http";
import { idempotent } from "../lib/idempotency";
import { describe } from "../lib/route-meta";
import {
	createPiece,
	deletePiece,
	listPieces,
	type PieceOwner,
	savePiece,
	wearPiece,
} from "../services/flair/pieces/pieces";

const MINUTE_MS = 60_000;
const tags = ["flair"];

const readLimit = rateLimit({
	key: "flair.pieces.read",
	max: 60,
	store: "memory",
	windowMs: MINUTE_MS,
});

const writeLimit = rateLimit({
	key: "flair.pieces.write",
	max: 30,
	store: "memory",
	windowMs: MINUTE_MS,
});

const pieceParam = z.object({ id: objectId });

const NOT_FOUND = { code: CODES.notFound, status: 404 } as const;
const PLUS = { code: CODES.plusRequired, status: 403 } as const;
const DESIGN = [
	{ code: CODES.pictureTooSmall, status: 400 },
	{ code: CODES.notOffered, status: 400 },
	{ code: CODES.pictureNotFound, status: 404 },
] as const;

const ownerOf = (c: Context<AppEnv>): PieceOwner => {
	const { plusUntil, steamId, userId } = currentProfile(c);
	return { plusUntil, steamId, userId };
};

export const flairPieceRoutes = new Hono<AppEnv>()
	.get(
		"/",
		describe({
			response: lookPiecesSchema,
			summary: "Nameplates, avatar frames and name styles you designed",
			tags,
		}),
		requireUser,
		readLimit,
		async (c) => c.json(await listPieces(ownerOf(c)))
	)
	.post(
		"/",
		describe({
			description:
				"A member keeps up to 5, all three kinds together. Colours that make a name hard to read are corrected.",
			errors: [PLUS, ...DESIGN, { code: CODES.limit, status: 409 }],
			response: lookPieceSavedSchema,
			status: 201,
			summary: "Keep a nameplate, frame or name style of your own (Titan+)",
			tags,
		}),
		requireUser,
		writeLimit,
		idempotent(),
		validate("json", lookPieceBodySchema),
		async (c) => c.json(await createPiece(ownerOf(c), c.req.valid("json")), 201)
	)
	.put(
		"/:id",
		describe({
			description: "A worn design changes for everyone at once.",
			errors: [
				PLUS,
				...DESIGN,
				{ code: CODES.wrongKind, status: 400 },
				NOT_FOUND,
			],
			response: lookPieceSavedSchema,
			summary: "Change a design of your own (Titan+)",
			tags,
		}),
		requireUser,
		writeLimit,
		validate("param", pieceParam),
		validate("json", lookPieceBodySchema),
		async (c) =>
			c.json(
				await savePiece(
					ownerOf(c),
					c.req.valid("param").id,
					c.req.valid("json")
				)
			)
	)
	.post(
		"/:id/wear",
		describe({
			description:
				"It goes in its slot; PUT /api/flair/equip with that kind and itemId null takes it off.",
			errors: [PLUS, NOT_FOUND],
			response: lookPieceWornSchema,
			summary: "Wear a design of your own (Titan+)",
			tags,
		}),
		requireUser,
		writeLimit,
		validate("param", pieceParam),
		async (c) => c.json(await wearPiece(ownerOf(c), c.req.valid("param").id))
	)
	.delete(
		"/:id",
		describe({
			errors: [NOT_FOUND],
			response: lookPieceDeletedSchema,
			summary: "Delete a design of your own, and take it off when it is worn",
			tags,
		}),
		requireUser,
		writeLimit,
		validate("param", pieceParam),
		async (c) => {
			await deletePiece(ownerOf(c), c.req.valid("param").id);
			return c.json({ deleted: true as const });
		}
	);

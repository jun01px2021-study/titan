/**
 * A player's saved nameplates, avatar frames and name styles (#1630),
 * `/api/flair/pieces`:
 *
 *   GET    /          the saved designs, the limit, which are worn
 *   POST   /          a new design                            Titan+
 *   PUT    /:id       change it; a worn one changes at once    Titan+
 *   POST   /:id/wear  put it in its slot                      Titan+
 *   DELETE /:id       delete the design
 *
 * A design is its own Flair id (./flair-piece). Taking it off is `PUT
 * /api/flair/equip { kind, itemId: null }`, as for any look. When Titan+ ends
 * the designs stay and a worn one stops showing; it shows again on renewal.
 */
import { z } from "zod";

import { flairLoadoutSchema } from "./flair";
import { pieceOfId } from "./flair-piece";
import { isOwnPieceId, PIECE_ID_MAX, PIECE_KINDS } from "./flair-piece-id";

/** Designs one player may keep, all three kinds together. */
export const LOOK_PIECE_MAX = 5;
export const LOOK_PIECE_NAME_MAX = 40;

export const LOOK_PIECE_ERROR_CODES = {
	/** Already LOOK_PIECE_MAX designs. */
	limit: "LOOK_PIECE_LIMIT",
	notFound: "LOOK_PIECE_NOT_FOUND",
	/** Its font or its effect is not in the shared lists. */
	notOffered: "LOOK_PIECE_NOT_OFFERED",
	/** No such picture among the player's own uploads, or it moves. */
	pictureNotFound: "LOOK_PICTURE_NOT_FOUND",
	pictureTooSmall: "LOOK_PICTURE_TOO_SMALL",
	plusRequired: "PLUS_REQUIRED",
	/** A saved design stays the kind it was made as. */
	wrongKind: "LOOK_PIECE_WRONG_KIND",
} as const;

/** The id of a player's own design ("plate-own:1..."). */
export const ownPieceIdSchema = z
	.string()
	.max(PIECE_ID_MAX)
	.refine((id) => isOwnPieceId(id) && pieceOfId(id) !== null, {
		message: "This is no design of a nameplate, avatar frame or name style.",
	});

export const lookPieceSchema = z.object({
	createdAt: z.string(),
	id: z.string(),
	kind: z.enum(PIECE_KINDS),
	name: z.string(),
	/** The Flair id it is worn under: the whole design. */
	piece: z.string(),
	updatedAt: z.string(),
});
export type LookPiece = z.infer<typeof lookPieceSchema>;

export const lookPiecesSchema = z.object({
	limit: z.number(),
	pieces: z.array(lookPieceSchema),
	/** False: the designs are kept, but cannot be changed or worn. */
	plus: z.boolean(),
	/** Ids of the designs in a slot, also while Titan+ is off. */
	worn: z.array(z.string()),
});
export type LookPieces = z.infer<typeof lookPiecesSchema>;

/** Body of a new design and of a save: the whole design every time. */
export const lookPieceBodySchema = z.object({
	name: z.string().trim().min(1).max(LOOK_PIECE_NAME_MAX),
	piece: ownPieceIdSchema,
});
export type LookPieceBody = z.infer<typeof lookPieceBodySchema>;

export const lookPieceSavedSchema = z.object({
	/** Whether colours of the name were corrected so that it can be read. */
	fixed: z.boolean(),
	piece: lookPieceSchema,
});
export type LookPieceSaved = z.infer<typeof lookPieceSavedSchema>;

export const lookPieceWornSchema = z.object({ equipped: flairLoadoutSchema });

export const lookPieceDeletedSchema = z.object({ deleted: z.literal(true) });

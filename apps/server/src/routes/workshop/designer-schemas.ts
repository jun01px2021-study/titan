// zod request schemas of the Item Designer (the `designer` part of a
// submission, the sound upload form, staff removal).
import { staffReasonSchema } from "@hype/contracts/admin";
import { DEATH_RAGDOLL_LOOK_KEYS } from "@hype/contracts/death-ragdolls";
import { pieceOfId } from "@hype/contracts/flair-piece";
import { isMadePieceId, PIECE_ID_MAX } from "@hype/contracts/flair-piece-id";
import { parseTitleGradient } from "@hype/contracts/title-gradient";
import {
	DESIGN_PICTURE_ID,
	DESIGNER_KIND_IDS,
} from "@hype/contracts/workshop-designer";
import { z } from "zod";

import { objectId } from "../../lib/http";

const HEX_COLOR = /^#?[0-9a-f]{6}$/i;
const LEADING_HASH = /^#/;

const hexColor = z
	.string()
	.regex(HEX_COLOR, "Invalid colour")
	.transform((s) => s.replace(LEADING_HASH, "").toLowerCase());

const kindId = z.enum(DESIGNER_KIND_IDS);

/** A nameplate, avatar frame or name style, as the id its item will have. */
const madeLook = z
	.string()
	.max(PIECE_ID_MAX)
	.refine((id) => isMadePieceId(id) && pieceOfId(id) !== null, "Invalid look");

/** `designer` of `POST /submissions`: what was made in the Item Designer. */
export const designerBody = z.object({
	color: hexColor.optional(),
	dyeBlu: hexColor.optional(),
	dyeRed: hexColor.optional(),
	/** A Title's or a Paint Can's gradient spec, instead of one colour. */
	gradient: z
		.string()
		.max(100)
		.refine((s) => parseTitleGradient(s) !== null, "Invalid gradient")
		.optional(),
	kind: kindId,
	/** How a Death Ragdoll's body looks, or the look a player designed. */
	look: z.union([z.enum(DEATH_RAGDOLL_LOOK_KEYS), madeLook]).optional(),
	/** The id of the player's uploaded picture (Trail, Emote, Badge). */
	picture: z.string().regex(DESIGN_PICTURE_ID).optional(),
	tagAfterName: z.boolean().optional(),
	/** With `#rrggbb` codes; checked against the game's limit in the service. */
	tagText: z.string().max(200).optional(),
	uploadId: objectId.optional(),
});

/** `POST /uploads/audio` (multipart): the cut WAV and the kind it is for. */
export const audioUploadForm = z.object({
	file: z.instanceof(File, { message: "Send the sound as a file" }),
	kind: kindId,
});

export const audioQuery = z.object({
	download: z.enum(["0", "1"]).optional(),
});

/** Staff removal: the reason goes to the staff audit log. */
export const removeUploadBody = staffReasonSchema;

export const uploadResult = z.object({
	bytes: z.number().int(),
	durationMs: z.number().int(),
	id: z.string(),
	kind: kindId,
	sampleRate: z.number().int(),
	sha256: z.string(),
});

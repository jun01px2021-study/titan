// Work package: flair. The nameplates, avatar frames and name styles a player
// designed for themselves (#1630): up to five, each a name and the Flair id the
// design is worn under (@hype/contracts/flair-piece: the id is the design). A
// worn one is that same id on the Profile (`flair.<kind>`), so a page that
// draws a player reads no row from here. Only
// apps/server/src/services/flair/pieces writes it. Deleting the account
// removes the rows.
import { PIECE_KINDS } from "@hype/contracts/flair-piece-id";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const lookPieceSchema = new Schema(
	{
		createdAt: { default: Date.now, immutable: true, type: Date },
		kind: { enum: PIECE_KINDS, immutable: true, required: true, type: String },
		name: { required: true, type: String },
		/** The id of the design ("plate-own:1..."). */
		piece: { required: true, type: String },
		/** Place in the list, from 0. Unique per player, which caps the count. */
		slot: { min: 0, required: true, type: Number },
		updatedAt: { default: Date.now, type: Date },
		userId: { ref: "User", required: true, type: ObjectId },
		wornAt: { default: null, type: Date },
	},
	{ collection: "look_pieces", versionKey: false }
);
lookPieceSchema.index({ userId: 1, slot: 1 }, { unique: true });

export const LookPieceModel = defineModel("LookPiece", lookPieceSchema);
export type LookPieceRow = InferSchemaType<typeof lookPieceSchema>;

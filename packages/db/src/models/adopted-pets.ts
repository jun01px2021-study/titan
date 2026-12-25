// The pet every player had picked with !pets before pets were items (#2012),
// kept as it was, and whether they got that pet as an item. One row per
// player: `_id` is the user id, so a second one can not exist.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

/**
 * - saved: waits for its item
 * - given: has its item (`petId`)
 * - staff: a pet only staff could pick, not moved
 * - unknown: a number that no pet has, not moved
 */
export const ADOPTED_PET_STATES = [
	"saved",
	"given",
	"staff",
	"unknown",
] as const;
export type AdoptedPetState = (typeof ADOPTED_PET_STATES)[number];

const adoptedPetMoveSchema = new Schema(
	{
		/** The user id, once more in `userId` for everything that reads by it. */
		_id: { required: true, type: ObjectId },
		/** When they picked the pet; absent on a choice without a time. */
		chosenAt: { type: Date },
		/** When the old choice was taken off their account (the item is given). */
		clearedAt: { type: Date },
		/** `gameSettings.petDye`: the item does not get it, dyes are not pet colours. */
		dye: { default: 0, type: Number },
		movedAt: { type: Date },
		name: { default: "", type: String }, // gameSettings.petName
		/** The copy they got. */
		petId: { ref: "InventoryItem", type: ObjectId },
		savedAt: { required: true, type: Date },
		skin: { default: 0, type: Number }, // gameSettings.petSkin, 0 the pet's own
		species: { required: true, type: Number }, // gameSettings.petType
		state: { enum: ADOPTED_PET_STATES, required: true, type: String },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "adopted_pet_moves" }
);
adoptedPetMoveSchema.index({ userId: 1 }, { unique: true });
adoptedPetMoveSchema.index({ state: 1 });

export const AdoptedPetMoveModel = defineModel(
	"AdoptedPetMove",
	adoptedPetMoveSchema
);
export type AdoptedPetMove = InferSchemaType<typeof adoptedPetMoveSchema>;

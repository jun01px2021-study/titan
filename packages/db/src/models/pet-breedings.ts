// Breeding (#2017): one row per litter a player paid, from the egg to the pet
// that hatched. What each pet was like is kept in the row, so the egg hatches
// and the family tree reads the same when a parent is traded away or gone.
import { PET_GENDERS } from "@hype/contracts/pets/gender";
import { isPetGenes } from "@hype/contracts/pets/genes";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { Mixed, ObjectId } = Schema.Types;

/** - growing: the egg waits, for its time or for the player
 *  - hatched: `young` is the pet that came out */
export const PET_BREEDING_STATES = ["growing", "hatched"] as const;
export type PetBreedingState = (typeof PET_BREEDING_STATES)[number];

/** A parent when it was paid, or the young when it hatched. */
const bredPetSchema = new Schema(
	{
		gender: { enum: [...PET_GENDERS], required: true, type: String },
		generation: { min: 1, required: true, type: Number },
		genes: { required: true, type: Mixed, validate: isPetGenes },
		/** The copy (inventory id) at that time. */
		petId: { ref: "InventoryItem", required: true, type: ObjectId },
		serial: { required: true, type: Number },
		/** Its number in pets.cfg. */
		species: { min: 1, required: true, type: Number },
		/** Effect id of an Unusual pet. */
		unusual: { type: Number },
	},
	{ _id: false }
);

const petBreedingSchema = new Schema(
	{
		hatchedAt: { type: Date },
		/** When the player was told that the egg is ready. */
		noticeAt: { type: Date },
		paidAt: { required: true, type: Date },
		/** Both parents. */
		parents: { required: true, type: [bredPetSchema] },
		/** Credits (cents). */
		price: { min: 0, required: true, type: Number },
		readyAt: { required: true, type: Date },
		state: { enum: PET_BREEDING_STATES, required: true, type: String },
		steamId: { required: true, type: String },
		userId: { ref: "User", required: true, type: ObjectId },
		young: { type: bredPetSchema },
	},
	{ collection: "pet_breedings" }
);
// One egg at a time (PET_BREEDING_AT_ONCE), also when two are paid at once.
petBreedingSchema.index(
	{ userId: 1 },
	{ partialFilterExpression: { state: "growing" }, unique: true }
);
petBreedingSchema.index({ userId: 1, paidAt: -1 });
petBreedingSchema.index({ state: 1, readyAt: 1 });
petBreedingSchema.index({ "parents.serial": 1 });
petBreedingSchema.index(
	{ "young.serial": 1 },
	{
		partialFilterExpression: { "young.serial": { $type: "number" } },
		unique: true,
	}
);

export const PetBreedingModel = defineModel("PetBreeding", petBreedingSchema);
export type PetBreeding = InferSchemaType<typeof petBreedingSchema>;
export type BredPet = InferSchemaType<typeof bredPetSchema>;

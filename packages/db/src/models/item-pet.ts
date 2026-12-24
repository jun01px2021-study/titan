import { isPetGenes } from "@hype/contracts/pets/genes";
import { Schema } from "mongoose";

/**
 * What makes a pet copy this one pet (#1608, `PetCopy` in @hype/contracts/pets):
 * its species, genes, name, XP and food. Species, genes, generation, parents
 * and birth never change; the rest does. Carried like the serial
 * (ITEM_COPY_FIELDS, BANK_COPY_FIELDS, parcels), so a pet that changes hands
 * is the same pet. Absent on every other copy.
 */
export const itemPetSchema = new Schema(
	{
		born: { required: true, type: Date },
		food: { max: 100, min: 0, required: true, type: Number },
		/** 1 for a pet nobody bred. */
		generation: { default: 1, min: 1, type: Number },
		/** PetGenes: a new kind of gene needs no change here. */
		genes: {
			required: true,
			type: Schema.Types.Mixed,
			validate: isPetGenes,
		},
		name: { default: "", type: String },
		/** Serials of its two parents, empty for a pet nobody bred. */
		parents: { default: [], type: [Number] },
		/** Its number in pets.cfg. */
		species: { min: 1, required: true, type: Number },
		xp: { default: 0, min: 0, type: Number },
	},
	{ _id: false }
);

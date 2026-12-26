import { PET_GENDERS } from "@hype/contracts/pets/gender";
import { isPetGenes } from "@hype/contracts/pets/genes";
import { Schema } from "mongoose";

/**
 * What makes a pet copy this one pet (#1608, `PetCopy` in @hype/contracts/pets):
 * its species, gender, genes, name, XP, food and earned titles. Species, gender,
 * genes, generation, parents, birth and when it is grown up never change; the
 * rest does. Carried like the serial
 * (ITEM_COPY_FIELDS, BANK_COPY_FIELDS, parcels), so a pet that changes hands
 * is the same pet. Absent on every other copy.
 */
export const itemPetSchema = new Schema(
	{
		born: { required: true, type: Date },
		/** Titles it earned that its XP does not tell (contracts/pets/earned-titles.ts, #1949). */
		earned: { default: undefined, type: [String] },
		food: { max: 100, min: 0, required: true, type: Number },
		/** Absent for the pets from before genders (contracts/pets/gender.ts, #2017). */
		gender: { enum: [...PET_GENDERS], type: String },
		/** 1 for a pet nobody bred. */
		generation: { default: 1, min: 1, type: Number },
		/** PetGenes: a new kind of gene needs no change here. */
		genes: {
			required: true,
			type: Schema.Types.Mixed,
			validate: isPetGenes,
		},
		/** When it is no longer a baby; absent for one that never was (#2017). */
		grownAt: { type: Date },
		/** Litters it had, and when it can breed again; absent for one that never bred (#2017). */
		litters: { min: 0, type: Number },
		name: { default: "", type: String },
		/** Serials of its two parents, empty for a pet nobody bred. */
		parents: { default: [], type: [Number] },
		restsUntil: { type: Date },
		/** Its number in pets.cfg. */
		species: { min: 1, required: true, type: Number },
		/** Key of the earned title it wears; absent for none. */
		title: { type: String },
		xp: { default: 0, min: 0, type: Number },
	},
	{ _id: false }
);

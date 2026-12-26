// Which saved TF2 loadout a player wears on Titan's servers, one per class and
// loadout preset (#1726). A row only points at the player's own creation: the
// items stay there and never become Titan items. No row means their own Steam
// items.
import {
	LOADOUT_PRESETS,
	PRESET_ID_MAX,
} from "@hype/contracts/loadout-presets";
import { TF_CLASSES } from "@hype/contracts/tf2-creations/common";
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

const tf2ActiveLoadoutSchema = new Schema(
	{
		class: { enum: TF_CLASSES, required: true, type: String },
		creationId: { ref: "Tf2Creation", required: true, type: ObjectId },
		/** The number of the loadout preset. */
		preset: {
			max: PRESET_ID_MAX,
			min: 0,
			required: true,
			type: Number,
		},
		/** The saved loadout a draft began with: "Save changes" writes there
		 * (#2031). Unset when the row wears a saved one itself. */
		savedId: { ref: "Tf2Creation", type: ObjectId },
		userId: { ref: "User", required: true, type: ObjectId },
	},
	{ collection: "tf2_active_loadouts", timestamps: true }
);
// One active loadout per class and preset.
const ONE_ROW = { userId: 1, class: 1, preset: 1 } as const;
tf2ActiveLoadoutSchema.index(ONE_ROW, { unique: true });
// A changed or deleted loadout finds its row.
tf2ActiveLoadoutSchema.index({ creationId: 1 });
tf2ActiveLoadoutSchema.index({ savedId: 1 }, { sparse: true });

/** The unique index from before the presets; it refuses a second preset. */
const OLD_ONE_ROW = "userId_1_class_1";
/**
 * `createIndexes` leaves the old index in place, so it goes here. A row from
 * before the presets was worn in every preset: each gets its own, unless the
 * player picked another one there since.
 */
tf2ActiveLoadoutSchema.static(
	"beforeSyncIndexes",
	async function spreadOverPresets() {
		const { collection } = this;
		const indexes = await collection.indexes();
		if (indexes.some((index) => index.name === OLD_ONE_ROW)) {
			await collection.dropIndex(OLD_ONE_ROW);
		}
		await collection.createIndex(ONE_ROW, { unique: true });
		const old = await collection.find({ preset: null }).toArray();
		if (old.length === 0) {
			return;
		}
		await collection.bulkWrite(
			old.flatMap(({ _id, ...row }) => [
				...Array.from({ length: LOADOUT_PRESETS }, (_, preset) => ({
					updateOne: {
						filter: { class: row.class, preset, userId: row.userId },
						update: {
							$setOnInsert: {
								createdAt: row.createdAt,
								creationId: row.creationId,
								updatedAt: row.updatedAt,
							},
						},
						upsert: true,
					},
				})),
				{ deleteOne: { filter: { _id } } },
			])
		);
	}
);

export const Tf2ActiveLoadoutModel = defineModel(
	"Tf2ActiveLoadout",
	tf2ActiveLoadoutSchema
);
export type Tf2ActiveLoadout = InferSchemaType<typeof tf2ActiveLoadoutSchema>;

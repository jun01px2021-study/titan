// Work package: workshop — publishing of an accepted item (#679): one row
// per submission, written in the accept's transaction and worked off by the
// `workshop-publish` job (apps/server services/workshop/publish). Closing or
// deleting the submission asks the same row for the way back.
// Steps and states: @hype/contracts/workshop-publish.
import {
	WORKSHOP_PUBLISH_STATES,
	WORKSHOP_PUBLISH_STEPS,
	type WorkshopPublishState,
	type WorkshopPublishStepId,
} from "@hype/contracts/workshop-publish";
import { Schema, type Types } from "mongoose";

import { defineModel } from "../lib/model";

const { ObjectId } = Schema.Types;

export interface WorkshopPublishStep {
	at: Date | null;
	message: string;
	/** Credits in cents the item is for sale at; the shop step's only. */
	price?: number | null;
	state: WorkshopPublishState;
}

export type WorkshopPublishSteps = Record<
	WorkshopPublishStepId,
	WorkshopPublishStep
>;

/** One row, as `.lean<WorkshopPublishRow>()` reads it. */
export interface WorkshopPublishRow {
	_id: Types.ObjectId;
	attempts: number;
	checkedAt: Date | null;
	fastdlAt: Date | null;
	heldPrice: number | null;
	itemId: Types.ObjectId;
	launcherAt: Date | null;
	open: boolean;
	packOwned: boolean;
	path: string;
	requestedAt: Date;
	retired: boolean;
	sha256: string;
	steps: WorkshopPublishSteps;
	submissionId: Types.ObjectId;
	uploadId: Types.ObjectId | null;
	wanted: "published" | "removed";
}

const stepSchema = new Schema(
	{
		at: { default: null, type: Date },
		message: { default: "", type: String },
		price: { default: null, min: 0, type: Number },
		state: {
			default: "pending",
			enum: WORKSHOP_PUBLISH_STATES,
			type: String,
		},
	},
	{ _id: false }
);

const workshopPublishSchema = new Schema(
	{
		/** Runs since the last request in which a step failed. */
		attempts: { default: 0, min: 0, type: Number },
		/** Last run (the job takes the longest untouched first). */
		checkedAt: { default: null, type: Date },
		/** Set before the first write to FastDL: there may be a file to undo. */
		fastdlAt: { default: null, type: Date },
		/** Shop price kept back until the file is out; null = nothing kept back. */
		heldPrice: { default: null, min: 0, type: Number },
		itemId: { ref: "StoreItem", required: true, type: ObjectId },
		/** Set before the first write to the launcher's bucket. */
		launcherAt: { default: null, type: Date },
		/** Work left for the job. */
		open: { default: true, type: Boolean },
		/** The launcher pack's entry for the file was added by this row. */
		packOwned: { default: false, type: Boolean },
		/** The game file, relative to tf/ ("" = none published here). */
		path: { default: "", type: String },
		/** The last accept, removal or retry: a run for an older one stops. */
		requestedAt: { required: true, type: Date },
		/** The removal retired the store item (another accept restores it). */
		retired: { default: false, type: Boolean },
		/** SHA-256 of the game file (the MP3 made from the upload). */
		sha256: { default: "", type: String },
		steps: Object.fromEntries(
			WORKSHOP_PUBLISH_STEPS.map((id) => [
				id,
				{ default: () => ({}), type: stepSchema },
			])
		),
		submissionId: {
			ref: "WorkshopSubmission",
			required: true,
			type: ObjectId,
			unique: true,
		},
		/** The attached sound; null for an item without a file. */
		uploadId: { default: null, ref: "WorkshopUpload", type: ObjectId },
		wanted: {
			default: "published",
			enum: ["published", "removed"],
			type: String,
		},
	},
	{ collection: "workshop_publishes", timestamps: true }
);
// The job's work list.
workshopPublishSchema.index({ open: 1, checkedAt: 1 });

export const WorkshopPublishModel = defineModel(
	"WorkshopPublish",
	workshopPublishSchema
);

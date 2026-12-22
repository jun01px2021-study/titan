// Asking for an accepted item to be published, or taken out again (#679).
// Written in the transaction of the accept, close or delete itself, so the
// `workshop-publish` job (./run) never misses one. Asking twice is one row.
import { WORKSHOP_PUBLISH_STEPS } from "@hype/contracts/workshop-publish";
import {
	type mongoose,
	WorkshopDesignModel,
	WorkshopPublishModel,
	WorkshopUploadModel,
} from "@hype/db";

import type { ClientSession, ObjectId } from "../common";
import { LIVE } from "../uploads";

type Id = ObjectId | string;

/** Every step from the start, for a new request on the same row. */
const freshStart = (now: Date) => ({
	attempts: 0,
	checkedAt: null,
	open: true,
	requestedAt: now,
	steps: Object.fromEntries(
		WORKSHOP_PUBLISH_STEPS.map((id) => [
			id,
			{ at: null, message: "", state: "pending" },
		])
	),
});

/** The sound uploaded with a submission; null for one without. */
export async function uploadOf(
	submissionId: Id
): Promise<mongoose.Types.ObjectId | null> {
	const design = await WorkshopDesignModel.findOne(
		{ workshopId: submissionId },
		{ uploadId: 1 }
	).lean<{ uploadId?: mongoose.Types.ObjectId | null }>();
	const upload = design?.uploadId
		? await WorkshopUploadModel.exists({ ...LIVE, _id: design.uploadId })
		: null;
	return upload ? (design?.uploadId ?? null) : null;
}

export interface PublishRequest {
	/** Shop price kept back until the file is out; null when it is on sale. */
	heldPrice: number | null;
	itemId: Id;
	submissionId: Id;
	uploadId: mongoose.Types.ObjectId | null;
}

/** An accept: publish the item. One that is published or on its way stays. */
export async function requestPublish(
	session: ClientSession,
	{ heldPrice, itemId, submissionId, uploadId }: PublishRequest
): Promise<void> {
	const now = new Date();
	const again = await WorkshopPublishModel.updateOne(
		{ submissionId, wanted: "removed" },
		{ $set: { ...freshStart(now), itemId, uploadId, wanted: "published" } },
		{ session }
	);
	if (again.matchedCount > 0) {
		return;
	}
	await WorkshopPublishModel.updateOne(
		{ submissionId },
		{
			$setOnInsert: {
				...freshStart(now),
				heldPrice,
				itemId,
				uploadId,
				wanted: "published",
			},
		},
		{ session, upsert: true }
	);
}

/** A close or delete: take out what was published. Nothing was: no-op. */
export async function requestRemoval(
	session: ClientSession,
	submissionId: Id
): Promise<void> {
	await WorkshopPublishModel.updateOne(
		{ submissionId, wanted: "published" },
		{ $set: { ...freshStart(new Date()), wanted: "removed" } },
		{ session }
	);
}

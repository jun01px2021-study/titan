// A new workshop submission (POST /submissions): needs 10 gems, not charged.
//
// `attemptId` is the client's id of one attempt to submit one thing. The
// submission's own `_id` is made from it, so the same attempt can never be
// saved twice: not after a lost answer, not from a double click, and not with
// a corrected title under another Idempotency-Key (#1721).
import { createHash } from "node:crypto";

import {
	type AlreadySubmittedDetails,
	WORKSHOP_ALREADY_SUBMITTED,
} from "@hype/contracts/workshop-attempt";
import type { WorkshopPlacement } from "@hype/contracts/workshop-destinations";
import {
	mongoose,
	ProfileModel,
	WorkshopChangelogModel,
	WorkshopPlacementModel,
	WorkshopSubmissionModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { openWorkshopReview } from "../workshop-reviews/store";
import { type Actor, type ObjectId, toObjectId, WorkshopError } from "./common";
import { planNewDesign, saveDesign, withDesign } from "./designer";
import {
	fieldsOf,
	insertParts,
	pickAMissionError,
	type SubmissionInput,
} from "./submission-fields";
import { SUBMISSION_GEMS_REQUIRED } from "./submission-rules";

/** An ObjectId as hex. */
const ID_LENGTH = 24;

export interface CreateOptions {
	/** One attempt to submit one thing (a UUID). */
	attemptId?: string;
	/** Where the item goes when accepted, already checked (`checkPlacement`). */
	placement?: WorkshopPlacement;
}

/** The submission `userId`'s attempt becomes: theirs alone, the same every time. */
export const attemptSubmissionId = (
	userId: string,
	attemptId: string
): ObjectId =>
	new mongoose.Types.ObjectId(
		createHash("sha256")
			.update(`workshop-submission:${userId}:${attemptId.toLowerCase()}`)
			.digest("hex")
			.slice(0, ID_LENGTH)
	);

/** 409 with the submission the attempt already made. */
class AlreadySubmittedError extends WorkshopError {
	override readonly details: AlreadySubmittedDetails;
	constructor(id: ObjectId, options?: ErrorOptions) {
		super(
			409,
			WORKSHOP_ALREADY_SUBMITTED,
			"You already submitted this. Open it to change its details.",
			options
		);
		this.details = { id: String(id) };
	}
}

async function insertSubmission(
	actor: Actor,
	input: SubmissionInput,
	_id: ObjectId,
	placement: WorkshopPlacement | undefined
): Promise<void> {
	const userId = toObjectId(actor.id);
	const steamId = actor.steamId ?? undefined;
	const design = await planNewDesign(actor, input);
	const fields = withDesign(fieldsOf(input), design);
	await withTransaction(async (session) => {
		await WorkshopSubmissionModel.create(
			[{ ...fields, _id, steamId, userId }],
			{ session }
		);
		await insertParts(session, _id, input);
		await WorkshopChangelogModel.create(
			[
				{
					description: "This is the beginning of the workshop submission.",
					steamId,
					title: "Submission Created",
					userId,
					workshopId: _id,
				},
			],
			{ session }
		);
		await saveDesign(session, actor, _id, design);
		if (placement) {
			await WorkshopPlacementModel.create(
				[{ ...placement, submissionId: _id, updatedById: userId }],
				{ session }
			);
		}
		// Staff decide on it with a vote, never one of them alone.
		await openWorkshopReview(
			{
				creatorId: userId,
				kind: "submission",
				subjectId: _id,
				title: input.title,
			},
			new Date(),
			session
		);
	});
}

/** POST /submissions — needs ≥ 10 gems (not charged, as in legacy). */
export async function createSubmission(
	actor: Actor,
	input: SubmissionInput,
	{ attemptId, placement }: CreateOptions = {}
): Promise<{ id: string }> {
	if (input.type === "Mission") {
		throw pickAMissionError();
	}
	const _id = attemptId
		? attemptSubmissionId(actor.id, attemptId)
		: new mongoose.Types.ObjectId();
	const saved = async () =>
		attemptId !== undefined &&
		(await WorkshopSubmissionModel.exists({ _id })) !== null;
	if (await saved()) {
		throw new AlreadySubmittedError(_id);
	}
	const profile = await ProfileModel.findOne(
		{ userId: toObjectId(actor.id) },
		{ gems: 1 }
	).lean();
	if ((profile?.gems ?? 0) < SUBMISSION_GEMS_REQUIRED) {
		throw new WorkshopError(
			403,
			"NOT_ENOUGH_GEMS",
			`You need ${SUBMISSION_GEMS_REQUIRED} gems to submit a workshop item`
		);
	}
	if (!input.title.trim()) {
		throw new WorkshopError(422, "MISSING_FIELDS", "A title is required");
	}
	try {
		await insertSubmission(actor, input, _id, placement);
	} catch (error) {
		// The same attempt, sent twice at once: the other one was saved first
		// (a duplicate id here, or its sound is attached by now).
		if (await saved()) {
			throw new AlreadySubmittedError(_id, { cause: error });
		}
		throw error;
	}
	return { id: String(_id) };
}

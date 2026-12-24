// What players do in an art contest (#404): send in a picture, take it back
// while submissions are open, and vote for one entry of somebody else while
// voting is open. The picture is one of the player's own uploads, which
// passed the checks of services/media; a contest never stores a file itself.
import {
	CONTEST_ERROR_CODES as CODES,
	type ContestType,
	contestPictureProblem,
} from "@hype/contracts/art-contests";
import type {
	contestEntryBodySchema,
	MyContestEntry,
} from "@hype/contracts/art-contests-schemas";
import { DomainError } from "@hype/contracts/errors";
import {
	ArtContestEntryModel,
	ArtContestVoteModel,
	MediaUploadModel,
} from "@hype/db";
import type { z } from "zod";

import { mediaBucket, UPLOADS_PREFIX } from "../media/storage";
import { retryOnDuplicate } from "../workshop/social-tx";
import { assertPhase, contestOf, type EntryDoc, entryNotFound } from "./common";
import { myEntryView } from "./views";

interface PictureSize {
	height: number;
	width: number;
}

const pictureRefused = (message: string) =>
	new DomainError(422, CODES.entryPicture, message);

/** The size of the player's own still upload, when it fits the contest. */
async function entryPicture(
	userId: string,
	uploadId: string,
	type: ContestType
): Promise<PictureSize> {
	const picture =
		mediaBucket() &&
		(await MediaUploadModel.findOne({
			animated: false,
			key: `${UPLOADS_PREFIX}${uploadId}.webp`,
			removedAt: { $exists: false },
			userId,
		})
			.select({ height: 1, width: 1 })
			.lean<PictureSize>());
	if (!picture) {
		throw pictureRefused(
			"Use a picture you uploaded yourself, and one that does not move."
		);
	}
	const problem = contestPictureProblem(type, picture);
	if (problem) {
		throw pictureRefused(problem);
	}
	return { height: picture.height, width: picture.width };
}

/** PUT /:id/entry: send in the player's one entry, or replace it. */
export async function enterContest(
	userId: string,
	contestId: string,
	{ title, uploadId }: z.output<typeof contestEntryBodySchema>
): Promise<MyContestEntry> {
	const contest = await contestOf(contestId);
	assertPhase(contest, "submissions");
	const size = await entryPicture(userId, uploadId, contest.type);
	const mine = { contestId: contest._id, userId };
	const before = await ArtContestEntryModel.findOne(mine).lean<EntryDoc>();
	const same = before?.uploadId === uploadId ? before : null;
	if (same?.removedAt) {
		throw pictureRefused(
			"Staff removed this picture from the contest. Use another one."
		);
	}
	const entry = await retryOnDuplicate(() =>
		ArtContestEntryModel.findOneAndUpdate(
			mine,
			{
				$set: {
					...size,
					removedAt: null,
					removedById: null,
					removedReason: "",
					// A new title keeps the entry's place; a new picture does not.
					submittedAt: same?.submittedAt ?? new Date(),
					title,
					uploadId,
				},
			},
			{ returnDocument: "after", upsert: true }
		).lean<EntryDoc>()
	);
	if (!entry) {
		throw entryNotFound();
	}
	return myEntryView(entry);
}

/** DELETE /:id/entry: nobody has voted yet, so nothing of it is left. */
export async function withdrawEntry(
	userId: string,
	contestId: string
): Promise<void> {
	const contest = await contestOf(contestId);
	assertPhase(contest, "submissions");
	// One staff removed stays on record.
	const { deletedCount } = await ArtContestEntryModel.deleteOne({
		contestId: contest._id,
		removedAt: null,
		userId,
	});
	if (deletedCount === 0) {
		throw entryNotFound();
	}
}

/** PUT /:id/vote: the player's one vote, or its move to another entry. */
export async function voteFor(
	userId: string,
	contestId: string,
	entryId: string
): Promise<void> {
	const contest = await contestOf(contestId);
	assertPhase(contest, "voting");
	const entry = await ArtContestEntryModel.findOne({
		_id: entryId,
		contestId: contest._id,
		removedAt: null,
	}).lean<EntryDoc>();
	if (!entry) {
		throw entryNotFound();
	}
	if (String(entry.userId) === userId) {
		throw new DomainError(
			403,
			CODES.ownEntry,
			"You cannot vote for your own entry."
		);
	}
	await retryOnDuplicate(() =>
		ArtContestVoteModel.updateOne(
			{ contestId: contest._id, userId },
			{ $set: { entryId: entry._id } },
			{ upsert: true }
		)
	);
}

/** DELETE /:id/vote. Taking back no vote is fine: the result is the same. */
export async function takeVoteBack(
	userId: string,
	contestId: string
): Promise<void> {
	const contest = await contestOf(contestId);
	assertPhase(contest, "voting");
	await ArtContestVoteModel.deleteOne({ contestId: contest._id, userId });
}

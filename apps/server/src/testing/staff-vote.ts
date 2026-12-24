// The staff vote on the Workshop (#1824) for suites about something else: it
// settles a submission, a mission or a balance change as its voters would.
// Loads the services when it is called, after the suite has set its test
// environment.

/** Staff accounts that can vote, for a suite whose staff have none. */
export async function addVoters(count = 2): Promise<void> {
	const { mongoose, UserModel } = await import("@hype/db");
	await UserModel.collection.insertMany(
		Array.from({ length: count }, () => {
			const _id = new mongoose.Types.ObjectId();
			return {
				_id,
				createdAt: new Date(),
				email: `${_id}@voter.invalid`,
				emailVerified: false,
				name: "Voter",
				role: "mod",
				updatedAt: new Date(),
			};
		})
	);
}

export interface SettledVote {
	/** The store item made from the submission, if any. */
	itemId: string | null;
	reviewId: string;
}

/**
 * As many voters as it takes vote the same way, one after another. `subjectId`
 * is the submission, the suggestion, or the vote itself for a balance change.
 */
export async function settleByVote(
	subjectId: string,
	choice: "accept" | "decline" = "accept",
	reason = "Checked it, and it is fine."
): Promise<SettledVote> {
	const { StoreItemChangeModel, UserModel } = await import("@hype/db");
	const { openMissingReviews } = await import(
		"../services/workshop-reviews/sweep"
	);
	const { findOpenReviewOf } = await import(
		"../services/workshop-reviews/store"
	);
	const { castWorkshopReviewVote } = await import(
		"../services/workshop-reviews/vote"
	);
	// Suites write submissions straight to the database, without a vote.
	await openMissingReviews();
	const review = await findOpenReviewOf(subjectId);
	if (!review) {
		throw new Error(`No open staff vote on ${subjectId}`);
	}
	for (const id of review.eligibleIds.slice(0, review.required)) {
		// biome-ignore lint/performance/noAwaitInLoops: votes come one after another
		const user = await UserModel.findById(id).lean();
		await castWorkshopReviewVote(
			{
				id: String(id),
				isRoot: false,
				name: user?.name ?? "Voter",
				role: user?.role ?? "mod",
			},
			review._id,
			{ choice, reason, revision: review.revision }
		);
	}
	const made = await StoreItemChangeModel.findOne({
		submissionId: subjectId,
	}).lean();
	return {
		itemId: made ? String(made.itemId) : null,
		reviewId: String(review._id),
	};
}

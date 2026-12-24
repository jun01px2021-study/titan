// The staff vote on a Workshop submission (#1824), through the API: as many
// seeded staff vote the same way as it needs.
import { WorkshopReviewModel } from "@hype/db";

import type { Seeder } from "../context";

export async function staffVote(
	s: Seeder,
	submissionId: string,
	choice: "accept" | "decline",
	reason: string
): Promise<void> {
	const review = await WorkshopReviewModel.findOne({
		status: "open",
		subjectId: submissionId,
	}).lean();
	if (!review) {
		return;
	}
	const voters = new Set(
		review.eligibleIds.slice(0, review.required).map(String)
	);
	for (const user of [...s.users.values()].filter((u) => voters.has(u.id))) {
		await s.attempt(
			user,
			"POST",
			`/admin/workshop-reviews/${review._id}/vote`,
			{ choice, reason, revision: review.revision }
		);
	}
}

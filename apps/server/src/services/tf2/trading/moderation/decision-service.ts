// The moderators' decisions: hide or restore a post. Each decision resolves
// the open reports on it. Callers pass a moderator (requireModerator); these
// never check a client field.

import type {
	ReportState,
	VisibilityInput,
	VisibilityResult,
} from "@hype/contracts/tf2-trading/moderation";
import { MAX_MODERATION_REASON } from "@hype/contracts/tf2-trading/moderation";
import {
	type Tf2PostDoc,
	type Tf2ReportDoc,
	Tf2TradePostModel,
	Tf2TradeReportModel,
} from "@hype/db";

import { requireModerator, type TradingActor } from "../access";
import { assertPlainText, notFound } from "../errors";
import { assertMaxLength } from "../limits";
import { asFilter } from "../posts/post-store";

/** Closes the open reports on one target with the moderator's decision. */
async function resolveReports(
	targetId: unknown,
	moderator: TradingActor,
	state: Exclude<ReportState, "open">,
	now: Date
): Promise<number> {
	const resolved = await Tf2TradeReportModel.updateMany(
		asFilter<Tf2ReportDoc>({ state: "open", targetId }),
		{ $set: { resolvedAt: now, resolvedBy: moderator.userId, state } }
	);
	return resolved.modifiedCount;
}

function reasonOf(input: VisibilityInput): string | null {
	const reason = input.reason ?? "";
	assertMaxLength(reason, MAX_MODERATION_REASON, "reason");
	assertPlainText(reason, "reason");
	return input.hidden ? reason : null;
}

/** A moderator hides or restores any post and resolves its open reports. */
export async function setPostVisibility(
	id: string,
	actor: TradingActor,
	input: VisibilityInput,
	now: Date
): Promise<VisibilityResult> {
	const moderator = requireModerator(actor); // SECURITY PASS: moderators only
	const hiddenReason = reasonOf(input);
	const post = await Tf2TradePostModel.findOneAndUpdate(
		asFilter<Tf2PostDoc>({ _id: id }),
		{
			$set: input.hidden
				? {
						hidden: true,
						hiddenAt: now,
						hiddenBy: moderator.userId,
						hiddenReason,
					}
				: { hidden: false, hiddenAt: null, hiddenBy: null, hiddenReason: null },
		},
		{ returnDocument: "after" }
	).lean<Tf2PostDoc>();
	if (!post) {
		throw notFound("Post");
	}
	return {
		hidden: post.hidden,
		hiddenReason: post.hiddenReason,
		id: post._id.toString(),
		resolvedReports: await resolveReports(
			post._id,
			moderator,
			input.hidden ? "hidden" : "kept",
			now
		),
	};
}

// Unlock a campaign contract with gems (#190, #751): the battle pass packs,
// and the weekly packs before their free day. The player's challenge rows are
// the unlock: once they are there, the pack counts for good and no price is
// shown again. The gems and the rows go in one transaction, fenced per user,
// so two clicks at once pay once. The page sends the price it showed; another
// price is refused instead of taken. A pack unlocked this way pays no random
// item (fixed-rewards.ts).
import type { ActivationResult } from "@hype/contracts/challenges";
import {
	ChallengeModel,
	ChallengeSetModel,
	type mongoose,
	UserChallengeModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import { debit } from "@hype/db/lib/wallet";

import type { Actor } from "./activation";
import {
	countActiveChallenges,
	ensureFenceDoc,
	fence,
	insertRows,
	TX_RETRIES,
	unmetRequirements,
} from "./eligibility";
import { ChallengeError } from "./errors";
import { isEventSet, isLive, needsGems } from "./rules";

/** The highest price a pack can have. */
export const MAX_GEM_PRICE = 1_000_000;

async function unlockOnce(
	actor: Actor,
	setId: mongoose.Types.ObjectId | string,
	gems: number,
	now: Date,
	session: mongoose.ClientSession
): Promise<ActivationResult> {
	await fence(actor.userId, session);
	const set = await ChallengeSetModel.findById(setId).session(session).lean();
	if (!(set && isLive(set, now)) || isEventSet(set)) {
		throw new ChallengeError("SET_UNAVAILABLE");
	}
	const owned = await UserChallengeModel.exists({
		setId: set._id,
		userId: actor.userId,
	}).session(session);
	if (owned) {
		throw new ChallengeError("ALREADY_ACCEPTED");
	}
	// Free since the page loaded (nothing to pay), or another price now.
	if (!(needsGems(set, now) && set.gemPrice === gems)) {
		throw new ChallengeError("PRICE_CHANGED");
	}
	const unmet = await unmetRequirements(actor.userId, set._id, session);
	if (unmet.length > 0) {
		throw new ChallengeError("REQUIREMENTS_UNMET");
	}
	const challenges = await ChallengeModel.find({ setId: set._id }, { _id: 1 })
		.sort({ _id: 1 })
		.session(session)
		.lean();
	if (challenges.length === 0) {
		throw new ChallengeError("SET_UNAVAILABLE");
	}
	await debit(actor.userId, "gems", gems, {
		meta: { name: set.name },
		reason: "challenges.unlock",
		ref: { id: set._id, type: "ChallengeSet" },
		session,
	});
	// No cap check: packs that start on their own go past it too (#644), and
	// the game picks the ones it takes (game-fit.ts).
	await insertRows(
		actor,
		set._id,
		challenges.map((c) => c._id),
		now,
		session,
		true
	);
	return {
		activeCount: await countActiveChallenges(actor.userId, now, session),
		categoryId: String(set.categoryId),
		setId: String(set._id),
		setName: set.name,
		status: "unlocked",
	};
}

/** Pay `gems` for the pack and start it. */
export async function unlockSet(
	actor: Actor,
	setId: mongoose.Types.ObjectId | string,
	gems: number,
	now = new Date()
): Promise<ActivationResult> {
	await ensureFenceDoc(actor.userId);
	return withTransaction(
		(session) => unlockOnce(actor, setId, gems, now, session),
		{ maxRetries: TX_RETRIES }
	);
}

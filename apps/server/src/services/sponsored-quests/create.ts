// Send a sponsored quest to staff: the server checks who is asking, the text,
// the objective and the limits, and takes the whole reward in the transaction
// that saves it. Two at once from one sponsor run one after the other (the
// write to their QuestSponsor row), so the open and daily limits hold.
import {
	SPONSORED_QUEST_LIMITS as L,
	type SponsoredQuestCreateInput,
	type SponsoredQuestCreateResult,
	sponsoredQuestPool,
} from "@hype/contracts/sponsored-quests";
import { mongoose, QuestSponsorModel, SponsoredQuestModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { assertNotTradeBanned } from "../core/trade-bans";
import { standingOf } from "../player-contracts/gates";
import { usd } from "../player-contracts/money";
import { authorDisplayName } from "../player-contracts/text";
import { assertMaySendCredits } from "../welcome-boost/hold";
import { summaryOf } from "./dto";
import {
	SPONSORED_QUEST_ERRORS as E,
	questInvalid,
	questNotEligible,
	SponsoredQuestError,
} from "./errors";
import { fundQuest } from "./money";
import { pickedTarget, sponsorReasons, sponsorTargets } from "./sponsors";
import { buildSponsored } from "./state";
import { cleanQuestText } from "./text";

type Id = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

const DAY_MS = 86_400_000;

const utcDay = (now: Date) =>
	new Date(Math.floor(now.getTime() / DAY_MS) * DAY_MS);

/** Waiting and live quests of one sponsor. */
export const openQuestsOf = (userId: Id, session?: Session): Promise<number> =>
	SponsoredQuestModel.countDocuments(
		{ status: { $in: ["pending", "live"] }, userId },
		{ session }
	).exec();

/** Credits this sponsor paid in since the start of the UTC day. */
async function fundedToday(
	userId: Id,
	now: Date,
	session: Session
): Promise<number> {
	const [row] = await SponsoredQuestModel.aggregate<{ total: number }>([
		{ $match: { createdAt: { $gte: utcDay(now) }, userId } },
		{ $group: { _id: null, total: { $sum: "$poolCents" } } },
	]).session(session);
	return row?.total ?? 0;
}

async function assertInLimits(
	userId: Id,
	poolCents: number,
	now: Date,
	session: Session
): Promise<void> {
	await QuestSponsorModel.updateOne(
		{ userId },
		{ $inc: { rev: 1 } },
		{ session, upsert: true }
	);
	if ((await openQuestsOf(userId, session)) >= L.maxOpenPerSponsor) {
		throw new SponsoredQuestError(
			E.openLimit.status,
			E.openLimit.code,
			`You already have ${L.maxOpenPerSponsor} open sponsored quests. Wait for one to end or cancel one.`
		);
	}
	const today = await fundedToday(userId, now, session);
	if (today + poolCents > L.dailyFundedMaxCents) {
		throw new SponsoredQuestError(
			E.dailyLimit.status,
			E.dailyLimit.code,
			`You can pay at most ${usd(L.dailyFundedMaxCents)} into sponsored quests per day (UTC). ${usd(Math.max(0, L.dailyFundedMaxCents - today))} is left today.`
		);
	}
}

export async function proposeSponsoredQuest(
	userId: string,
	input: SponsoredQuestCreateInput,
	now = new Date()
): Promise<SponsoredQuestCreateResult> {
	const standing = await standingOf(userId, now);
	if (!standing) {
		throw questNotEligible(["Profile not found."]);
	}
	const reasons = sponsorReasons(standing);
	if (reasons.length > 0) {
		throw questNotEligible(reasons);
	}
	const target = pickedTarget(
		await sponsorTargets(standing, now),
		input.target
	);
	const poolCents = sponsoredQuestPool(input.rewardCents, input.slots);
	if (poolCents > L.poolMaxCents) {
		throw questInvalid(
			`The rewards together are over the ${usd(L.poolMaxCents)} limit of one quest.`,
			"slots"
		);
	}
	const text = cleanQuestText(input.description);
	// Built now as well, so an objective nobody can finish never takes credits.
	const { goal, task } = input;
	const { quest: built } = await buildSponsored(
		{ description: "", goal, task },
		null
	);
	const sponsorId = new mongoose.Types.ObjectId(userId);
	const id = new mongoose.Types.ObjectId();
	const balanceCents = await withTransaction(async (session) => {
		// Again inside the transaction: a ban may have come after the checks.
		const sponsor = { steamId: standing.steamId, userId: sponsorId };
		await assertNotTradeBanned(sponsor, [], now, session);
		await assertMaySendCredits(sponsor, [sponsor], now, session);
		await assertInLimits(sponsorId, poolCents, now, session);
		const balance = await fundQuest(sponsorId, id, poolCents, session);
		await SponsoredQuestModel.create(
			[
				{
					_id: id,
					createdAt: now,
					description: text || built.description,
					durationDays: input.durationDays,
					escrowCents: poolCents,
					goal,
					kind: target.kind,
					objective: built.description,
					poolCents,
					rewardCents: input.rewardCents,
					...(target.kind === "server" && {
						serverId: new mongoose.Types.ObjectId(target.id),
						serverName: target.name,
					}),
					slots: input.slots,
					status: "pending",
					steamId: standing.steamId,
					task,
					userId: sponsorId,
					userName: authorDisplayName(standing.name),
				},
			],
			{ session }
		);
		return balance;
	});
	return { balanceCents, quest: await summaryOf(id) };
}

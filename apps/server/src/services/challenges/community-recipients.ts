// Who the chest of a met community goal goes to.
import {
	CommunityChallengeContributionModel,
	type mongoose,
	ProfileModel,
} from "@hype/db";

import { skipsOf } from "../progression/seasons/rewards";

type Id = mongoose.Types.ObjectId;

/**
 * The accounts of these helpers by steamid; one recorded by steamid only is
 * looked up in the profiles. Without an account they are left out.
 */
export async function accountsOf(
	helpers: readonly { steamId: string; userId?: unknown }[],
	session: mongoose.ClientSession
): Promise<Map<string, Id>> {
	const missing = helpers.filter((c) => !c.userId).map((c) => c.steamId);
	const profiles = missing.length
		? await ProfileModel.find(
				{ steamId: { $in: missing } },
				{ steamId: 1, userId: 1 }
			)
				.session(session)
				.lean()
		: [];
	const bySteam = new Map(profiles.map((p) => [p.steamId, p.userId]));
	const out = new Map<string, Id>();
	for (const c of helpers) {
		const userId = (c.userId ?? bySteam.get(c.steamId)) as Id | undefined;
		if (userId) {
			out.set(c.steamId, userId);
		}
	}
	return out;
}

/**
 * Who gets the chest of the goal now, of the helpers without it. A week that
 * pays by place follows the season payout: no points, a ban or a deleted or
 * left out account gets nothing.
 */
export async function chestRecipients(
	week: { _id: Id; rewardsByPlace?: boolean | null },
	session: mongoose.ClientSession,
	now: Date
): Promise<{ steamId: string; userId: Id }[]> {
	const byPlace = week.rewardsByPlace === true;
	const helpers = await CommunityChallengeContributionModel.find(
		{
			rewardedAt: null,
			weekId: week._id,
			...(byPlace ? { points: { $gt: 0 } } : {}),
		},
		{ steamId: 1, userId: 1 }
	)
		.session(session)
		.lean();
	const accounts = await accountsOf(helpers, session);
	const recipients = new Map<string, { steamId: string; userId: Id }>();
	for (const [steamId, userId] of accounts) {
		recipients.set(String(userId), { steamId, userId });
	}
	const list = [...recipients.values()];
	if (!byPlace) {
		return list;
	}
	const skips = await skipsOf(
		list.map((r) => ({ ...r, rank: 0 })),
		now
	);
	return list.filter((r) => !skips.has(String(r.userId)));
}

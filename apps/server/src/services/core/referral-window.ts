// Who may still say who invited them (#2090): a player whose first game on our
// servers is at most `referralClaimDays` old (a server setting, 7 by default),
// or who has not played yet. Any older play record, those of the old site and
// servers included, makes a player "not new".
import { REFERRAL_CLAIM_DAYS_DEFAULT } from "@hype/contracts/referral-claim";
import type { ReferralRules } from "@hype/contracts/referrals";
import { SERVERS_CONFIG_KEY, ServersConfigModel } from "@hype/db";

import { type HistoryPlayer, playHistory } from "../welcome-boost/history";
import { REFERRAL_RULES } from "./referral-rules";

const DAY_MS = 86_400_000;

async function claimWindowMs(): Promise<number> {
	const doc = await ServersConfigModel.findOne(
		{ key: SERVERS_CONFIG_KEY },
		{ referralClaimDays: 1 }
	).lean<{ referralClaimDays?: number } | null>();
	return (doc?.referralClaimDays ?? REFERRAL_CLAIM_DAYS_DEFAULT) * DAY_MS;
}

/** The rules with the time to claim as it is set now. */
export async function referralRules(): Promise<ReferralRules> {
	return { ...REFERRAL_RULES, claimWindowMs: await claimWindowMs() };
}

/** Is this player new enough to say who invited them? */
export async function mayClaimReferral(
	player: HistoryPlayer,
	now = new Date()
): Promise<boolean> {
	const before = new Date(now.getTime() - (await claimWindowMs()));
	const { older } = await playHistory(player, { before });
	return !older;
}

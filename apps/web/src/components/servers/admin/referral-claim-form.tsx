"use client";

import {
	REFERRAL_CLAIM_DAYS_HINT,
	referralClaimDaysNumber,
} from "@hype/contracts/referral-claim";

import { ConfigNumberForm } from "./config-number-form";

/** How long a new player can say who invited them (#2090). */
export function ReferralClaimForm({
	days,
	queryKey,
}: {
	days: number;
	queryKey: readonly string[];
}) {
	return (
		<ConfigNumberForm
			about="A new player can say who invited them for this many days after their first join on a game server, with !invite in game or with an invite link."
			hint={REFERRAL_CLAIM_DAYS_HINT}
			label="Days after the first join"
			note="It counts for everyone at once, players who joined before too."
			parse={referralClaimDaysNumber}
			queryKey={queryKey}
			setting="referralClaimDays"
			title="Time to say who invited you"
			value={days}
		/>
	);
}

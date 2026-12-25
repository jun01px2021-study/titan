/**
 * The share card of a player's invite link (#2090), read without a session. A
 * code nobody has gives null, which shares as the site.
 */
import type { ReferralInvite } from "@hype/contracts/referrals";

import type { DetailCardModel } from "./detail-card";
import { playerInviteCard } from "./player-invite-model";
import { cardRead } from "./read";

/** Same shape the page accepts. */
const CODE_RE = /^\d{1,17}$/;

/** /join/[code] */
export async function loadPlayerInvite(
	code: string | undefined
): Promise<DetailCardModel | null> {
	if (!(code && CODE_RE.test(code))) {
		return null;
	}
	const invite = await cardRead<ReferralInvite>(
		`/api/core/referrals/invite/${code}`
	);
	return invite?.player ? playerInviteCard(invite) : null;
}

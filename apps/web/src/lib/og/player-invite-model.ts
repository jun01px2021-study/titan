/**
 * What the share card of a player's invite link shows (#2090): who invites
 * and what both sides get. Not the server they are on, since a chat app keeps
 * the picture long after they leave it. Pure; player-invite-load.ts reads the
 * data.
 */
import { plainPlayerName } from "@hype/contracts/colour-codes";
import type { ReferralInvite } from "@hype/contracts/referrals";

import type { DetailCardModel } from "./detail-card";
import { countOf, formatCount } from "./text";

/** /join/[code] */
export function playerInviteCard({
	player,
	rules,
}: Pick<ReferralInvite, "player" | "rules">): DetailCardModel {
	const name = plainPlayerName(player.name) || "a Titan player";
	const title = `Play with ${name}`;
	const reward = countOf(rules.rewardGems, "gem");
	return {
		alt: `${title} on titan.tf: ${reward} for each of you`,
		art: { kind: "avatar", src: player.avatar || null },
		facts: [
			{ label: "Gems for you", value: formatCount(rules.rewardGems) },
			{ label: "Gems for your friend", value: formatCount(rules.rewardGems) },
		],
		kind: "Invite",
		text: "Join them in Team Fortress 2 on Titan. You both get gems once you have played.",
		title,
	};
}

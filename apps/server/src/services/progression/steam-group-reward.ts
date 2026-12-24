// The daily reward for members of the titan.tf Steam group (#154): its amounts,
// and what a player reads when it cannot be collected. The claim itself is
// ./dailies.ts, the membership check services/commerce/steam-group.ts.
import type { SteamGroupState } from "@hype/contracts/progression";

import { isPlusActive } from "../core/badges";

/** Gems a day. Between an arcade play (5) and the daily visit (10). */
export const STEAM_GROUP_GEMS = { member: 5, plus: 10 } as const;

export const steamGroupGems = (
	plusUntil: Date | null | undefined,
	now: Date
): number =>
	isPlusActive(plusUntil, now)
		? STEAM_GROUP_GEMS.plus
		: STEAM_GROUP_GEMS.member;

/** Why there is no reward, for every answer that is not "member". */
export const STEAM_GROUP_REFUSALS = {
	"not-member": {
		code: "NOT_IN_GROUP",
		message: "You are not in our Steam group yet. Join it, then try again.",
	},
	private: {
		code: "STEAM_GROUPS_HIDDEN",
		message:
			"Your Steam groups are hidden. Set your Steam profile to public, then try again.",
	},
	unavailable: {
		code: "STEAM_UNAVAILABLE",
		message: "Steam is not answering right now. Try again in a minute.",
	},
} as const satisfies Record<
	Exclude<SteamGroupState, "member">,
	{ code: string; message: string }
>;

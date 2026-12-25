// Who a player report is about, when it was opened from the player's menu or
// profile (#2061). The Steam ID comes from the page's address, so the server
// looks the player up itself: the report then names that player, whatever name
// the form sent.
import { UserModel } from "@hype/db";

import { SITE_URL } from "../constants";
import { SupportError } from "../errors";
import type { ObjectIdType } from "../mongo";
import { loadPeople, personOrUnknown } from "../people";
import type { Actor } from "../tickets";

/**
 * Their name on the site and the line staff read first, or the name as typed
 * for someone who plays without a Titan account.
 */
export async function reportedPlayer(
	actor: Actor,
	{ nickname, steamId }: { nickname: string; steamId?: string }
): Promise<{ intro: string; nickname: string }> {
	if (!steamId) {
		return { intro: "", nickname };
	}
	if (steamId === actor.steamId) {
		throw new SupportError(
			400,
			"CANNOT_REPORT_SELF",
			"You cannot report yourself."
		);
	}
	const user = await UserModel.findOne({ steamId }, { _id: 1 }).lean<{
		_id: ObjectIdType;
	} | null>();
	if (!user) {
		return { intro: `Steam ID ${steamId}\n\n`, nickname };
	}
	const { name } = personOrUnknown(await loadPeople([user._id]), user._id);
	return {
		intro: `[Titan profile](${SITE_URL}/u/${steamId}) (Steam ID ${steamId})\n\n`,
		nickname: name,
	};
}

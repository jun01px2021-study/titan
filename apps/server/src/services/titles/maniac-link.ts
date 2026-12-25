// "Link your Discord to get the role" (#779), for a player who holds a Maniac
// title and has not linked: on their own profile while it is so, and once as
// a notification with their first title. The notification is also what
// `!inbox` and the unread count show in game (game/players-chat/inbox.ts).
//
// Nobody is told while the titles or the Discord roles are off, nor with a
// private profile: that one never gets a Maniac role.
import type { ManiacTitle } from "@hype/contracts/maniac-titles";
import {
	AccountModel,
	type mongoose,
	ProfileModel,
	TitleGrantModel,
} from "@hype/db";

import { logEvent } from "../../lib/request-log";
import { notify } from "../core/notifications";
import { rolesOn } from "../discord-bot/role-nudge";
import { maniacSettings } from "./maniac-settings";

type UserId = mongoose.Types.ObjectId | string;

/** Whether linking Discord is what this holder of a Maniac title still lacks. */
export async function lacksDiscordLink(userId: UserId): Promise<boolean> {
	if (!rolesOn()) {
		return false;
	}
	const { settings } = await maniacSettings();
	if (!settings.enabled) {
		return false;
	}
	const [link, hidden] = await Promise.all([
		AccountModel.exists({ providerId: "discord", userId }),
		ProfileModel.exists({ "settings.privateProfile": true, userId }),
	]);
	return !(link || hidden);
}

/**
 * Tells a player who just got `title` how to get its role, with the first
 * Maniac title they ever get and never again. Never rejects: the title is
 * theirs either way, and the profile says the same.
 */
export async function tellToLinkDiscord(
	userId: string,
	title: ManiacTitle,
	source: string
): Promise<void> {
	try {
		// Grants stay on record after a title is lost.
		const given = await TitleGrantModel.countDocuments({ source, userId });
		if (given !== 1 || !(await lacksDiscordLink(userId))) {
			return;
		}
		await notify({
			category: "activity",
			href: "/settings/connections",
			message: `Link your Discord to get the ${title.name} role on our server. Then run /sharing state:On there.`,
			push: false,
			recipientId: userId,
			title: "Get your Maniac role",
			type: "title.maniac_discord",
		});
	} catch (error) {
		logEvent("warn", { action: "titles.maniac_link_hint_failed" }, error);
	}
}

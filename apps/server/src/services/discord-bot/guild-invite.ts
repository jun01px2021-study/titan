// `/guild accept:True`: the asker takes the open invite a guild sent them, the
// same as the button on the guild's page (joinGuild). Only ever an invite: a
// guild that is open or takes requests is joined on the website, where the
// player sees what they agree to.
import { guildTagSchema } from "@hype/contracts/guilds";
import { GuildPendingModel } from "@hype/db";

import { getActiveBan } from "../core/bans";
import { GuildError } from "../guilds/errors";
import { loadGuildByTag, oid, openPending } from "../guilds/guards";
import { joinGuild } from "../guilds/membership";
import { findAsker } from "./asker";
import type { GuildInviteAnswer } from "./world-schemas";

async function guildOf(rawTag: string) {
	const tag = guildTagSchema.safeParse(rawTag);
	if (!tag.success) {
		return null;
	}
	try {
		return await loadGuildByTag(tag.data);
	} catch (error) {
		if (error instanceof GuildError && error.status === 404) {
			return null;
		}
		throw error;
	}
}

/** Accept the invite of the guild with this tag, in any case. */
export async function acceptGuildInvite(
	discordId: string,
	rawTag: string
): Promise<GuildInviteAnswer> {
	const asker = await findAsker(discordId);
	if (!asker) {
		return { status: "not_linked" };
	}
	const guild = await guildOf(rawTag);
	if (!guild) {
		return { status: "not_found" };
	}
	// The website has no session for a banned player; the bot asks here.
	if (await getActiveBan(asker.steamId)) {
		return { status: "banned" };
	}
	const invite = await GuildPendingModel.exists({
		guildId: guild._id,
		kind: "invite",
		userId: oid(asker.userId),
		...openPending(new Date()),
	});
	if (!invite) {
		return { status: "no_invite" };
	}
	try {
		await joinGuild(
			{ id: asker.userId, name: asker.name, steamId: asker.steamId },
			guild.tag
		);
	} catch (error) {
		// Full, already in a guild, or changed at that moment: the site's words.
		if (error instanceof GuildError) {
			return { message: error.message, status: "refused" };
		}
		throw error;
	}
	return { name: guild.name, status: "joined", tag: guild.tag };
}

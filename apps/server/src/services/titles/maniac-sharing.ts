// The Maniacs who may be shown in the community Discord (#779): the same rule
// as the Discord roles (discord-bot/role-sync.ts). Discord linked, sharing
// turned on (/sharing), no private profile, no ban.
import { AccountModel, type mongoose, ProfileModel } from "@hype/db";

import { bannedAmong } from "../core/bans";

type ObjectId = mongoose.Types.ObjectId;

/** User id → name, of those among `userIds` who may be shown in Discord. */
export async function sharingPlayers(
	userIds: readonly ObjectId[],
	now = new Date()
): Promise<Map<string, string>> {
	if (userIds.length === 0) {
		return new Map();
	}
	const links = await AccountModel.find({
		providerId: "discord",
		shareRank: true,
		userId: { $in: [...userIds] },
	})
		.select({ userId: 1 })
		.lean<{ userId: ObjectId }[]>();
	const profiles = await ProfileModel.find({
		"settings.privateProfile": { $ne: true },
		userId: { $in: links.map((link) => link.userId) },
	})
		.select({ name: 1, steamId: 1, userId: 1 })
		.lean<{ name?: string; steamId: string; userId: ObjectId }[]>();
	const banned = await bannedAmong(profiles, now);
	return new Map(
		profiles
			.filter((_, i) => !banned[i])
			.map((p) => [String(p.userId), p.name || p.steamId])
	);
}

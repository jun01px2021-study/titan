// What staff see about the player before they hand a withdrawal to the bot:
// the name, an active ban, and what is still owed from payments taken back.
import { BanModel, ProfileModel } from "@hype/db";
import { activeBanFilter } from "@hype/db/lib/bans";

import type { ObjectId } from "../commerce/types";
import { owedBy } from "./owed";

export interface PayoutPlayer {
	banned: boolean;
	name: string;
	owed: { credits: number; gems: number };
}

export async function payoutPlayers(
	orders: { steamId?: string; userId: ObjectId }[],
	now: Date
): Promise<(order: { steamId?: string; userId: ObjectId }) => PayoutPlayer> {
	const userIds = orders.map((o) => o.userId);
	const steamIds = orders.flatMap((o) => (o.steamId ? [o.steamId] : []));
	const [profiles, bans, owed] = await Promise.all([
		ProfileModel.find({ userId: { $in: userIds } }, "userId name").lean<
			{ name?: string; userId: ObjectId }[]
		>(),
		BanModel.find(
			activeBanFilter({ $in: steamIds }, now, "any"),
			"steamId"
		).lean<{ steamId: string }[]>(),
		owedBy(userIds),
	]);
	const names = new Map(profiles.map((p) => [String(p.userId), p.name ?? ""]));
	const banned = new Set(bans.map((b) => b.steamId));
	return ({ steamId, userId }) => ({
		banned: banned.has(steamId ?? ""),
		name: names.get(String(userId)) ?? "",
		owed: {
			credits: owed(userId, "credits"),
			gems: owed(userId, "gems"),
		},
	});
}

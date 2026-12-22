// What staff see about the player before they hand a withdrawal to the bot:
// the name, an active ban, and what is still owed from payments taken back.
import { BanModel, KeyPaymentModel, ProfileModel } from "@hype/db";
import { activeBanFilter } from "@hype/db/lib/bans";

import type { ObjectId } from "../commerce/types";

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
	const [profiles, bans, debts] = await Promise.all([
		ProfileModel.find({ userId: { $in: userIds } }, "userId name").lean<
			{ name?: string; userId: ObjectId }[]
		>(),
		BanModel.find(
			activeBanFilter({ $in: steamIds }, now, "any"),
			"steamId"
		).lean<{ steamId: string }[]>(),
		KeyPaymentModel.aggregate<{
			_id: { product: string; userId: ObjectId };
			owed: number;
		}>([
			{
				$match: {
					"refund.owedAmount": { $gt: 0 },
					userId: { $in: userIds },
				},
			},
			{
				$group: {
					_id: { product: "$product", userId: "$userId" },
					owed: { $sum: "$refund.owedAmount" },
				},
			},
		]),
	]);
	const names = new Map(profiles.map((p) => [String(p.userId), p.name ?? ""]));
	const banned = new Set(bans.map((b) => b.steamId));
	const owed = new Map(
		debts.map((d) => [`${d._id.product}:${String(d._id.userId)}`, d.owed])
	);
	return ({ steamId, userId }) => ({
		banned: banned.has(steamId ?? ""),
		name: names.get(String(userId)) ?? "",
		owed: {
			credits: owed.get(`credits:${String(userId)}`) ?? 0,
			gems: owed.get(`gems:${String(userId)}`) ?? 0,
		},
	});
}

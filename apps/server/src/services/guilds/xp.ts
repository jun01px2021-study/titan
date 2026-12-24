// Guild XP (#245): what a member's play adds to their guild. Called inside
// the transaction of the thing that earned it (a contract turned in, a
// challenge or daily contract finished, a team contract won, a supply drop
// searched), so it is written once with it or not at all. Numbers:
// @hype/contracts/guilds-xp-rules.
//
// - Nothing in the first 24 hours in a guild (`countsForGuild`), like the
//   weekly contracts: changing guilds never carries a day's play along.
// - At most GUILD_XP_DAILY_CAP a member a UTC day, counted on the member's
//   own row in the same transaction. Two events of one player at once write
//   the same row, so one of them runs again and sees the other. A new member
//   row starts at 0, but only counts a day later: leaving and coming back
//   opens no second cap.
// - The guild row is not touched here: `applyGuildXp` (./xp-apply.ts, a job)
//   adds the pending rows up, so a full server never fights over one row.
import {
	countsForGuild,
	type GuildXpSource,
	guildXpDay,
	guildXpToAdd,
} from "@hype/contracts/guilds-rules";
import { GuildMemberModel, GuildXpModel, type mongoose } from "@hype/db";

type ObjectId = mongoose.Types.ObjectId;

interface EarnerLean {
	_id: ObjectId;
	guildId: ObjectId;
	joinedAt?: Date | null;
	xpDay?: string | null;
	xpToday?: number | null;
}

export interface GuildXpInput {
	/** When it was earned. */
	at: Date;
	/** The one thing it is for (a run, a challenge row, a game event). */
	id: ObjectId | string;
	source: GuildXpSource;
	userId: ObjectId;
}

/** Adds the guild XP of one thing a player did; returns what counted. */
export async function addGuildXp(
	{ at, id, source, userId }: GuildXpInput,
	session: mongoose.ClientSession
): Promise<number> {
	const member = await GuildMemberModel.findOne(
		{ userId },
		{ guildId: 1, joinedAt: 1, xpDay: 1, xpToday: 1 },
		{ session }
	).lean<EarnerLean>();
	if (
		!(member && countsForGuild(member.joinedAt?.getTime() ?? 0, at.getTime()))
	) {
		return 0;
	}
	// An event that comes in late counts for the newest day already begun.
	const earned = guildXpDay(at.getTime());
	const day =
		member.xpDay && member.xpDay > earned ? String(member.xpDay) : earned;
	const today = member.xpDay === day ? (member.xpToday ?? 0) : 0;
	const amount = guildXpToAdd(source, today);
	const key = `${source}:${String(id)}`;
	if (amount === 0 || (await GuildXpModel.exists({ key }).session(session))) {
		return 0;
	}
	await GuildXpModel.create(
		[
			{
				amount,
				at,
				guildId: member.guildId,
				key,
				pending: true,
				source,
				userId,
			},
		],
		{ session }
	);
	await GuildMemberModel.updateOne(
		{ _id: member._id },
		{ $inc: { xp: amount }, $set: { xpDay: day, xpToday: today + amount } },
		{ session }
	);
	return amount;
}

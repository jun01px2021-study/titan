// Guild land as players see it: the map of all plots, open to everyone, and
// the land of the player's own guild with what each member poured. Reads only.

import {
	dripsAt,
	farmStage,
	farmWeeklyPay,
	nextDripInSeconds,
} from "@hype/contracts/farm-catalog";
import type {
	GuildLandCrop,
	GuildLandMap,
	GuildLandMine,
	GuildLandOwner,
	GuildLandPlot,
	GuildLandShare,
} from "@hype/contracts/farm-guild-land";
import {
	canPayGuildUpkeep,
	GUILD_LAND,
	type GuildCropId,
	guildCrop,
	guildCropPay,
} from "@hype/contracts/farm-guild-land-rules";
import { guildCan } from "@hype/contracts/guilds-limits";
import {
	FarmGuildPlotModel,
	FarmGuildShareModel,
	GuildMemberModel,
	GuildModel,
	ProfileModel,
} from "@hype/db";

import type { GuildLean, MemberLean } from "../guilds/dto";
import {
	addNameTags,
	PLAYER_PROJECTION,
	type ProfileLean,
	playerRef,
} from "../stats/player-ref";
import { FARM_ERRORS } from "./errors";
import {
	type GuildPlot,
	type GuildPlotCrop,
	guildPlotOf,
	isGuildCropRipe,
} from "./guild-plots";
import { clockOf, type ObjectId, peekPlot, type Session } from "./plot";
import { paidThisWeek } from "./weekly-pay";

/** Most members of a crop on the page, and most ripe shares paid at once. */
export const SHARES_MAX = 100;

export interface GuildShareRow {
	_id: ObjectId;
	cropId: GuildCropId;
	drips: number;
	paidCents: number;
	paidXp: number;
	userId: ObjectId;
}

type OwnerLean = Pick<
	GuildLean,
	"_id" | "color" | "emblem" | "name" | "pattern" | "tag" | "xp"
>;
const OWNER_FIELDS = "color emblem name pattern tag xp";

const ownerDto = (guild: OwnerLean): GuildLandOwner => ({
	color: guild.color,
	emblem: guild.emblem,
	guildXp: guild.xp ?? 0,
	id: String(guild._id),
	name: guild.name,
	pattern: guild.pattern ?? null,
	tag: guild.tag,
});

function cropDto(crop: GuildPlotCrop | null | undefined): GuildLandCrop | null {
	if (!crop) {
		return null;
	}
	const { name, water: need } = guildCrop(crop.cropId);
	return {
		id: crop.cropId,
		name,
		need,
		ripe: isGuildCropRipe(crop),
		stage: farmStage(crop.water, need),
		water: crop.water,
	};
}

const plotDto = (plot: GuildPlot, guild: GuildLandOwner): GuildLandPlot => ({
	crop: cropDto(plot.crop),
	guild,
	harvests: plot.harvests,
	number: plot.number,
});

/** Guilds by id; one that disbanded is missing. */
export async function landOwners(
	ids: readonly ObjectId[]
): Promise<Map<string, GuildLandOwner>> {
	const guilds = await GuildModel.find({ _id: { $in: ids } })
		.select(OWNER_FIELDS)
		.lean<OwnerLean[]>();
	return new Map(guilds.map((guild) => [String(guild._id), ownerDto(guild)]));
}

/** Every plot of guild land, in order, with the guild that owns it. */
export async function guildLandMap(now: Date): Promise<GuildLandMap> {
	const rows = await FarmGuildPlotModel.find({ paidUntil: { $gt: now } })
		.limit(GUILD_LAND.plots)
		.lean<GuildPlot[]>();
	const guildById = await landOwners(rows.map((row) => row.guildId));
	const rowByNumber = new Map(rows.map((row) => [row.number, row]));
	return {
		plots: Array.from({ length: GUILD_LAND.plots }, (_, i) => {
			const row = rowByNumber.get(i + 1);
			const guild = row && guildById.get(String(row.guildId));
			return row && guild
				? plotDto(row, guild)
				: { crop: null, guild: null, harvests: 0, number: i + 1 };
		}),
	};
}

/** The guild a player is in, with their rank; null without one. */
export async function guildOfPlayer(
	userId: ObjectId,
	session?: Session
): Promise<{ guild: GuildLean; rank: MemberLean["rank"] } | null> {
	const options = session ? { session } : {};
	const member = await GuildMemberModel.findOne(
		{ userId },
		null,
		options
	).lean<MemberLean>();
	const guild = member
		? await GuildModel.findOne(
				{ _id: member.guildId },
				null,
				options
			).lean<GuildLean>()
		: null;
	return member && guild ? { guild, rank: member.rank } : null;
}

/** The player's shares of ripe crops that are not paid in full yet. */
export async function ripeShares(
	userId: ObjectId,
	session?: Session
): Promise<GuildShareRow[]> {
	return await FarmGuildShareModel.find(
		{ collected: false, ripeAt: { $ne: null }, userId },
		null,
		session ? { session } : {}
	)
		.sort({ ripeAt: 1, _id: 1 })
		.limit(SHARES_MAX)
		.lean<GuildShareRow[]>();
}

/** What a share still has to pay. */
export function shareLeft(row: GuildShareRow): { cents: number; xp: number } {
	const pay = guildCropPay(row.cropId, row.drips);
	return {
		cents: Math.max(0, pay.cents - row.paidCents),
		xp: Math.max(0, pay.xp - row.paidXp),
	};
}

export const sumLeft = (rows: readonly GuildShareRow[]) =>
	rows.map(shareLeft).reduce(
		(sum, left) => ({
			cents: sum.cents + left.cents,
			xp: sum.xp + left.xp,
		}),
		{ cents: 0, xp: 0 }
	);

/** Who watered the crop that stands now, most drips first. */
async function sharesOf(crop: GuildPlotCrop): Promise<GuildLandShare[]> {
	const rows = await FarmGuildShareModel.find({ runId: crop.runId })
		.sort({ drips: -1, _id: 1 })
		.limit(SHARES_MAX)
		.lean<GuildShareRow[]>();
	const profiles = await ProfileModel.find({
		userId: { $in: rows.map((row) => row.userId) },
	})
		.select(PLAYER_PROJECTION)
		.limit(SHARES_MAX)
		.lean<ProfileLean[]>();
	const byUser = new Map(profiles.map((p) => [String(p.userId), p]));
	const shares = rows.flatMap((row) => {
		const profile = byUser.get(String(row.userId));
		return profile
			? [
					{
						profile,
						share: {
							cents: guildCropPay(row.cropId, row.drips).cents,
							drips: row.drips,
							player: playerRef(profile),
						},
					},
				]
			: [];
	});
	await addNameTags(
		shares.map(({ profile, share }) => ({ player: share.player, profile }))
	);
	return shares.map(({ share }) => share);
}

/** The land of the player's guild and what waits for the player. */
export async function myGuildLand(
	userId: ObjectId,
	now: Date
): Promise<GuildLandMine> {
	const [farm, mine, ripe, paidCents] = await Promise.all([
		peekPlot(userId, now),
		guildOfPlayer(userId),
		ripeShares(userId),
		paidThisWeek(userId, now),
	]);
	if (!farm) {
		throw FARM_ERRORS.profileNotFound();
	}
	const plot = mine ? await guildPlotOf(mine.guild._id, now) : null;
	const clock = dripsAt(clockOf(farm), now.getTime());
	const waiting = sumLeft(ripe);
	return {
		drips: clock.drips,
		guild: mine ? ownerDto(mine.guild) : null,
		manages: guildCan(mine?.rank, "land"),
		nextDripInSeconds: nextDripInSeconds(clock, now.getTime()),
		plot:
			mine && plot
				? {
						...plotDto(plot, ownerDto(mine.guild)),
						canPayUpkeep: canPayGuildUpkeep(
							plot.paidUntil.getTime(),
							now.getTime()
						),
						paidUntil: plot.paidUntil.toISOString(),
						shares: plot.crop ? await sharesOf(plot.crop) : [],
					}
				: null,
		waiting: { ...waiting, payCents: farmWeeklyPay(paidCents, waiting.cents) },
	};
}

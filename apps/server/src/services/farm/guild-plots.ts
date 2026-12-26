// The plots of guild land: load, the one conditional write each change goes
// through, and how a plot gets free again. The rules are in
// @hype/contracts/farm-guild-land-rules; what players do is ./guild-land.ts.
//
// Land is a guild's until `paidUntil`, by the server's clock. After that it is
// free to buy, whether or not its row is still there: every read asks for the
// time, a buyer clears the row, and the job (jobs/pkg-guilds.ts) clears the
// rest. A crop that was not ripe is gone with the land; shares of ripe crops
// stay with the players who poured the water.
import {
	GUILD_LAND,
	type GuildCropId,
	guildCrop,
} from "@hype/contracts/farm-guild-land-rules";
import { DAY_MS } from "@hype/contracts/utc-day";
import { FarmGuildPlotModel, FarmGuildShareModel, GuildModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import type { GuildLean } from "../guilds/dto";
import { notifyAll, officerIds } from "../guilds/guards";
import { FARM_ERRORS } from "./errors";
import type { ObjectId, PlotChanges, Session } from "./plot";

export interface GuildPlotCrop {
	cropId: GuildCropId;
	plantedAt: Date;
	ripeAt?: Date | null;
	runId: ObjectId;
	water: number;
}

export interface GuildPlot {
	_id: ObjectId;
	boughtAt: Date;
	crop?: GuildPlotCrop | null;
	guildId: ObjectId;
	harvests: number;
	number: number;
	paidUntil: Date;
	remindedFor?: Date | null;
	v: number;
}

/** The page guild land is on. */
export const GUILD_LAND_PAGE = "/arcade/farm/guilds";

/** Lapsed plots cleared, and plots reminded of, per run of the job. */
const JOB_BATCH = 50;

export const isGuildCropRipe = (crop: GuildPlotCrop): boolean =>
	crop.water >= guildCrop(crop.cropId).water;

/** The land a guild owns now, or null. */
export async function guildPlotOf(
	guildId: ObjectId,
	now: Date,
	session?: Session
): Promise<GuildPlot | null> {
	return await FarmGuildPlotModel.findOne(
		{ guildId, paidUntil: { $gt: now } },
		null,
		session ? { session } : {}
	).lean<GuildPlot>();
}

/** The one write of a plot: matches the version that was read. */
export async function saveGuildPlot(
	plot: GuildPlot,
	changes: PlotChanges,
	session: Session
): Promise<GuildPlot> {
	const after = await FarmGuildPlotModel.findOneAndUpdate(
		{ _id: plot._id, v: plot.v },
		{
			...(changes.$set ? { $set: changes.$set } : {}),
			$inc: { ...changes.$inc, v: 1 },
		},
		{ returnDocument: "after", session }
	).lean<GuildPlot>();
	if (!after) {
		throw FARM_ERRORS.guildLandChanged();
	}
	return after;
}

/** Clears the plots that match, with what was poured into unripe crops. */
export async function dropGuildPlots(
	filter: Record<string, unknown>,
	session: Session
): Promise<GuildPlot[]> {
	const plots = await FarmGuildPlotModel.find(filter, null, { session })
		.limit(JOB_BATCH)
		.lean<GuildPlot[]>();
	if (plots.length === 0) {
		return [];
	}
	await FarmGuildPlotModel.deleteMany(
		{ _id: { $in: plots.map((plot) => plot._id) } },
		{ session }
	);
	const runs = plots.flatMap((plot) => (plot.crop ? [plot.crop.runId] : []));
	if (runs.length > 0) {
		await FarmGuildShareModel.deleteMany(
			{ ripeAt: null, runId: { $in: runs } },
			{ session }
		);
	}
	return plots;
}

/** Tells the ranks that manage the land of a guild about it. */
export async function tellOfficers(
	plot: GuildPlot,
	news: { message: string; title: string; type: string },
	session: Session
): Promise<void> {
	const guild = await GuildModel.findOne({ _id: plot.guildId }, null, {
		session,
	}).lean<GuildLean>();
	if (!guild) {
		return;
	}
	const officers = await officerIds(guild, session);
	await notifyAll(
		officers.map((recipientId) => ({
			...news,
			href: GUILD_LAND_PAGE,
			recipientId,
			tag: guild.tag,
		})),
		session
	);
}

/** Clears the matching plots whose time is up and tells their guilds. */
export async function freeLapsedPlots(
	filter: Record<string, unknown>,
	now: Date,
	session: Session
): Promise<number> {
	const plots = await dropGuildPlots(
		{ ...filter, paidUntil: { $lte: now } },
		session
	);
	for (const plot of plots) {
		// biome-ignore lint/performance/noAwaitInLoops: one session runs one operation at a time
		await tellOfficers(
			plot,
			{
				message: `Nobody paid the upkeep of plot ${plot.number}, so it is for sale again. Shares of ripe crops can still be collected.`,
				title: "Guild land is gone",
				type: "guild.land_lost",
			},
			session
		);
	}
	return plots.length;
}

/** Reminds the officers of one plot, once for each end of its paid time. */
async function remind(plot: GuildPlot): Promise<boolean> {
	return await withTransaction(async (session) => {
		const marked = await FarmGuildPlotModel.updateOne(
			{ _id: plot._id, v: plot.v },
			{ $inc: { v: 1 }, $set: { remindedFor: plot.paidUntil } },
			{ session }
		);
		if (marked.modifiedCount === 0) {
			return false;
		}
		await tellOfficers(
			plot,
			{
				message: `The upkeep of plot ${plot.number} runs out in less than ${GUILD_LAND.reminderDays} days. Any member can pay for another week.`,
				title: "Guild land upkeep is due",
				type: "guild.land_due",
			},
			session
		);
		return true;
	});
}

/** The job: free what nobody paid for, remind of what is due soon. */
export async function runGuildLandUpkeep(
	now: Date
): Promise<{ freed: number; reminded: number }> {
	const lapsed = await FarmGuildPlotModel.exists({ paidUntil: { $lte: now } });
	const freed = lapsed
		? await withTransaction((session) => freeLapsedPlots({}, now, session))
		: 0;
	const due = await FarmGuildPlotModel.find({
		$expr: { $ne: ["$remindedFor", "$paidUntil"] },
		paidUntil: {
			$gt: now,
			$lte: new Date(now.getTime() + GUILD_LAND.reminderDays * DAY_MS),
		},
	})
		.limit(JOB_BATCH)
		.lean<GuildPlot[]>();
	let reminded = 0;
	for (const plot of due) {
		// biome-ignore lint/performance/noAwaitInLoops: one small transaction for each plot, at most 24
		reminded += (await remind(plot)) ? 1 : 0;
	}
	return { freed, reminded };
}

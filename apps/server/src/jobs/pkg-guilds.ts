// Work package: guilds - keep the leaderboard totals (sum of the members'
// XP and play time) current. Membership changes refresh their guild at
// once; this catches up with XP and play time earned in game. Also closes
// ended guild contract weeks (services/guilds/contracts.ts) and scores and
// places them (services/guilds/week-scores.ts), then settles and pairs guild
// rivals (services/guilds/rivals.ts). Every minute the guild XP the members
// earned is added to their guild and new levels are paid
// (services/guilds/xp-apply.ts).

import { closeEndedGuildContractWeeks } from "../services/guilds/contract-weeks";
import { runGuildRivals } from "../services/guilds/rivals";
import { refreshStaleGuilds } from "../services/guilds/stats";
import { scoreGuildWeeks } from "../services/guilds/week-scores";
import { applyGuildXp, payGuildLevels } from "../services/guilds/xp-apply";
import { defineJob, type Job } from "./types";

/** Guilds re-summed per run (each reads at most 50 profiles and playtimes). */
const BATCH = 500;

const guildStats = defineJob({
	name: "guild-stats",
	async run(ctx) {
		const refreshed = await refreshStaleGuilds(BATCH, ctx.signal);
		ctx.log("refreshed guild totals", { refreshed });
		return { refreshed };
	},
	schedule: "*/10 * * * *",
});

/**
 * Freeze the bars of guild contract weeks that have ended, so last week's
 * results are fixed soon after Monday 00:00 UTC (the results page also
 * closes its own week on first read). Then score the closed weeks that have
 * no score yet and give each guild its place once all are in. Once last
 * week is final, settle its rivalries and pair this week's rivals.
 */
const guildContractWeeks = defineJob({
	name: "guild-contract-weeks",
	async run(ctx) {
		const now = Date.now();
		const closed = await closeEndedGuildContractWeeks(now, ctx.signal);
		const { placed, scored } = await scoreGuildWeeks(now, ctx.signal);
		const { matched, settled } = await runGuildRivals(now);
		const counts = { closed, matched, placed, scored, settled };
		ctx.log("closed guild contract weeks", counts);
		return counts;
	},
	schedule: "*/10 * * * *",
});

/** Adds the guild XP earned since the last run, then pays new guild levels. */
const guildXp = defineJob({
	name: "guild-xp",
	async run(ctx) {
		const now = new Date();
		const { guilds, levels } = await applyGuildXp(now, ctx.signal);
		const { members } = await payGuildLevels(now, ctx.signal);
		const counts = { guilds, levels, paid: members };
		if (guilds > 0 || members > 0) {
			ctx.log("added guild XP", counts);
		}
		return counts;
	},
	schedule: "* * * * *",
});

export const guildsJobs: Job[] = [guildStats, guildContractWeeks, guildXp];

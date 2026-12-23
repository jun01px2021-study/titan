// The job pool (#853), the themes that feed it (#1411) and the campaign copies
// that left it (#1627).
import { campaignsLeaveMarket } from "../services/challenges/campaigns-leave-market";
import { fitContractsOnce } from "../services/challenges/contract-fit";
import { endGatheringOnce } from "../services/challenges/gathering-ended";
import { convertEndedThemes } from "../services/challenges/theme-jobs";
import { raiseClassReunionOnce } from "../services/game/challenges-contracts/job-pool/class-reunion";
import { seedJobPoolOnce } from "../services/game/challenges-contracts/job-pool/seed";
import { markOffered } from "../services/progression/contract-rotation";
import { restockContracts } from "../services/progression/contracts";
import { defineJob, type Job } from "./types";

const hourKey = (now: Date) => now.toISOString().slice(0, 13);

/**
 * Writes the pool's jobs and the guild contracts once per database, then
 * restocks contracts without an offer, so the first jobs of the new pool are
 * on the board right away and not only after midnight. After a full run it is
 * a no-op; staff own the jobs from then on.
 */
export const seedJobPoolJob = defineJob({
	name: "seed-job-pool",
	async run(ctx) {
		const now = ctx.startedAt;
		const seed = await seedJobPoolOnce();
		const raised = await raiseClassReunionOnce();
		if (raised) {
			ctx.log("guild contract goals raised", { raised });
		}
		if (!seed) {
			return { done: true, stocked: 0 };
		}
		const { stocked } =
			seed.created.length > 0
				? await restockContracts({
						now,
						onlyEmpty: true,
						runKey: `job-pool:${hourKey(now)}`,
					})
				: { stocked: 0 };
		const result = {
			created: seed.created.length,
			done: seed.skipped.length === 0,
			existing: seed.existing.length,
			skipped: seed.skipped,
			stocked,
		};
		ctx.log("job pool seeded", result);
		return result;
	},
	runOnStart: true,
	schedule: "11 * * * *", // hourly until every job exists
});

/**
 * Challenges of ended themes become jobs, with no staff step: within an hour
 * of a pack's end its jobs are written and on the board, then they take turns
 * with the rest of the pool.
 */
export const convertEndedThemesJob = defineJob({
	name: "convert-ended-themes",
	async run(ctx) {
		const now = ctx.startedAt;
		const report = await convertEndedThemes(now);
		const { createdIds, ...rest } = report;
		if (createdIds.length === 0) {
			return { ...rest, stocked: 0 };
		}
		const { stocked } = await restockContracts({
			contractIds: createdIds,
			now,
			runKey: `themes:${hourKey(now)}`,
		});
		await markOffered(createdIds, now);
		const result = { ...rest, stocked };
		ctx.log("ended themes added to the job pool", result);
		return result;
	},
	runOnStart: true,
	schedule: "14 * * * *",
});

/**
 * Campaigns are not on the Market (#1627): copies made for their packs leave
 * the board and drop fees paid on them go back
 * (services/challenges/campaigns-leave-market.ts). Hourly, because a server of
 * the version before can still write a copy while a new one takes over; with
 * nothing left it only reads.
 */
const campaignsLeaveMarketJob = defineJob({
	name: "campaigns-leave-market",
	async run(ctx) {
		const result = await campaignsLeaveMarket(ctx.startedAt);
		if (result.copies.length + result.returned.length > 0) {
			ctx.log("campaign copies left the market", { ...result });
		}
		return result;
	},
	runOnStart: true,
	schedule: "23 * * * *",
});

/**
 * The 2026 Gathering is over (#1495): a one-time step at the first deploy
 * takes its jobs off the board and puts its pack's end date back
 * (services/challenges/gathering-ended.ts), a single marker read after that.
 */
const endGatheringJob = defineJob({
	name: "gathering-2026-ended",
	async run(ctx) {
		const result = await endGatheringOnce(ctx.startedAt);
		if (result) {
			ctx.log("gathering jobs switched off", { ...result });
		}
		return result;
	},
	runOnStart: true,
	schedule: "19 * * * *",
});

/**
 * Contracts whose rule did not fit their mode or their own words (#1747): put
 * right once at the first deploy (services/challenges/contract-fit.ts), a
 * single marker read after that.
 */
const fitContractsJob = defineJob({
	name: "contracts-fit-modes",
	async run(ctx) {
		const result = await fitContractsOnce(ctx.startedAt);
		const done = result && {
			changed: result.changed.length,
			left: result.left,
		};
		if (done) {
			ctx.log("contracts put right", done);
		}
		return done;
	},
	runOnStart: true,
	schedule: "17 * * * *",
});

export const jobPoolJobs: readonly Job[] = [
	seedJobPoolJob,
	convertEndedThemesJob,
	campaignsLeaveMarketJob,
	endGatheringJob,
	fitContractsJob,
];

// The job pool (#853) and the themes that feed it (#1411).
import { convertEndedThemes } from "../services/challenges/theme-jobs";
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

export const jobPoolJobs: readonly Job[] = [
	seedJobPoolJob,
	convertEndedThemesJob,
];

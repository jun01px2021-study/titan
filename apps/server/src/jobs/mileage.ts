// Mileage for days played (#326, services/mileage).
import { settlePlayedDays } from "../services/mileage/settle";
import { defineJob, type Job } from "./types";

/** Pays the days and anniversaries of everyone who played, once each. */
const settle = defineJob({
	name: "mileage-settle",
	async run(ctx) {
		const report = await settlePlayedDays(ctx.startedAt, ctx.signal);
		if (report.paid > 0) {
			ctx.log("mileage paid", { ...report });
		}
		if (report.failed > 0) {
			await ctx.alert(
				"mileage-settle-failed",
				`Mileage of ${report.failed} players could not be paid. The next run tries again.`,
				{ failed: report.failed }
			);
		}
		return report;
	},
	schedule: "41 * * * *", // hourly
	timeoutMs: 10 * 60_000,
});

export const mileageJobs: Job[] = [settle];

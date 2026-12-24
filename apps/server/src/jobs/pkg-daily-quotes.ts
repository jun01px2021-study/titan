// Work package: quote of the day (titantf/titan#195). The day's pick needs no
// job: the first read of a UTC day makes it (services/daily-quotes).
import { seedDailyQuotesOnce } from "../services/daily-quotes/seed";
import { defineJob, type Job } from "./types";

/** The quotes the list starts with, added once; a no-op from then on. */
const seedDailyQuotes = defineJob({
	name: "seed-daily-quotes",
	async run(ctx) {
		const result = await seedDailyQuotesOnce();
		if (result) {
			ctx.log("added the first daily quotes", { ...result });
		}
		return result ?? { changed: 0 };
	},
	runOnStart: true,
	schedule: "17 * * * *",
	timeoutMs: 60_000,
});

export const dailyQuotesJobs: Job[] = [seedDailyQuotes];

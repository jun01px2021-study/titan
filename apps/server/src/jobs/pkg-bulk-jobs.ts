// Bulk jobs (#1721): opens, crafts and claims what a player asked for with one
// press, whatever happens to their page (services/bulk-jobs).
import { runBulkJobs } from "../services/bulk-jobs/worker";
import { defineJob, type Job } from "./types";

/**
 * A new job asks for a run through the change stream (stream/triggers.ts) and
 * a run with work left asks for the next one, so the schedule only picks up
 * what a crash left behind. So does the run at the start of each deploy.
 */
export const bulkJobs = defineJob({
	name: "bulk-jobs",
	run: (ctx) => runBulkJobs({ signal: ctx.signal }),
	runOnStart: true,
	schedule: "*/2 * * * *",
	timeoutMs: 2 * 60_000,
});

export const bulkJobsJobs: readonly Job[] = [bulkJobs];

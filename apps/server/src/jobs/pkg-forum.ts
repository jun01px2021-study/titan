// Work package: forum — extra scheduled jobs owned by this package (append here).
import { autoArchiveThreads } from "../services/forum/archive";
import { reindexForum } from "../services/forum/maintenance";
import type { Job } from "./types";
import { defineJob } from "./types";

/**
 * Rebuilds forum caches (view/comment/reaction/like counters, last activity,
 * thread tag ids, poll back-refs) from the source collections. Run once after
 * the legacy import (POST /api/jobs/forum-reindex/run) and nightly to fix drift.
 * Pure recomputation → idempotent.
 */
const forumReindex = defineJob({
	name: "forum-reindex",
	resume: true,
	async run(ctx) {
		return await reindexForum((message) => ctx.log(message));
	},
	schedule: "17 4 * * *", // daily 04:17 UTC
	timeoutMs: 30 * 60_000,
});

/**
 * Archives threads with no activity for the days staff set (#451): they
 * move to the Archive tab and become read-only. Pinned threads stay.
 */
const forumAutoArchive = defineJob({
	name: "forum-auto-archive",
	resume: true,
	async run(ctx) {
		return await autoArchiveThreads((message) => ctx.log(message));
	},
	schedule: "37 4 * * *", // daily 04:37 UTC, after the reindex
	timeoutMs: 10 * 60_000,
});

export const forumJobs: Job[] = [forumReindex, forumAutoArchive];

// The We Are Titan picture pack of Titan Desktop follows the wall (#1798).
import {
	rebuildWearePack,
	WEARE_PACK_JOB,
} from "../services/content/weare-rebuild";
import { defineJob, type Job } from "./types";

/**
 * Publishes the pack again when pictures were added to the wall or taken off
 * it (services/content/weare-rebuild.ts). Also runs right after staff take a
 * picture off. Nothing changed: two reads and no write.
 */
const wearePackJob = defineJob({
	name: WEARE_PACK_JOB,
	resume: true,
	async run(ctx) {
		const result = await rebuildWearePack({ signal: ctx.signal });
		if (result.state === "published") {
			ctx.log("published the We Are Titan pack again", { ...result });
		} else if (result.state === "held") {
			await ctx.alert(
				"many-pictures-gone",
				`The We Are Titan pack was not updated: ${result.gone} of its pictures are gone from the wall. If that is right, run scripts/build-weare-pack.ts.`,
				{ ...result }
			);
		} else if (result.state === "failed") {
			await ctx.alert(
				"pictures-unreadable",
				`The We Are Titan pack was not updated: ${result.failed.length} new pictures could not be read. The next run tries again.`,
				{ failed: result.failed.slice(0, 10) }
			);
		}
		return result;
	},
	schedule: "17 5 * * *", // daily 05:17 UTC
	timeoutMs: 30 * 60_000,
});

export const wearePackJobs: Job[] = [wearePackJob];

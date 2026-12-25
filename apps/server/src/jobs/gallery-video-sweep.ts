import { sweepVideoUploads } from "../services/gallery/videos-upload";
import { defineJob } from "./types";

/**
 * Videos for the photo wall nobody sent a part of for a day (#1141): what was
 * sent goes from the private bucket, with the row. One that fails stays for
 * the next hour's run.
 */
export const galleryVideoSweepJob = defineJob({
	name: "gallery-video-sweep",
	async run(ctx) {
		const result = await sweepVideoUploads(ctx.startedAt);
		ctx.log("unfinished videos thrown away", { ...result });
		return result;
	},
	schedule: "23 * * * *",
});

// The Titan Family Photo (#385), every five minutes: adds the yearly weekend
// from 1 December and plays the rounds of its map poll. A missed or repeated
// run changes nothing twice.
import { dueNow } from "../services/events/family-photo/dates";
import { tendPolls } from "../services/events/family-photo/poll";
import { addPhoto } from "../services/events/family-photo/runs";
import { defineJob } from "./types";

export const familyPhotoJob = defineJob({
	name: "family-photo",
	async run(ctx) {
		const day = dueNow(new Date());
		const added = day !== null && (await addPhoto(day));
		if (added) {
			ctx.log("added the family photo weekend", { day });
		}
		const polls = await tendPolls();
		if (polls.decided + polls.opened > 0) {
			ctx.log("moved the family photo map poll on", { ...polls });
		}
		return { added, ...polls };
	},
	runOnStart: true,
	schedule: "*/5 * * * *",
	timeoutMs: 55_000,
});

// Bred pet eggs (#2017), every five minutes: whoever has one that is ready to
// hatch is told, once per egg. Hatching itself is the player's press on the
// site, so a missed run delays only the notification.
import { tellReadyEggs } from "../services/inventory/pets/breeding";
import { defineJob } from "./types";

export const petBreedingJob = defineJob({
	name: "pet-breeding",
	async run(ctx) {
		const told = await tellReadyEggs(ctx.signal);
		if (told > 0) {
			ctx.log("told players that their egg is ready", { told });
		}
		return { told };
	},
	schedule: "*/5 * * * *",
	timeoutMs: 4 * 60_000,
});

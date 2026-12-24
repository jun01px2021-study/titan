// Game domain: economy — scheduled jobs (aggregated by apps/server/src/jobs/pkg-game.ts).
import { defineJob, type Job } from "../../../jobs/types";
import { settlePinatas } from "./pinata";

/**
 * Every minute: Piñatas hung ten minutes ago pay what nobody picked up to the
 * player who hung them (#1770). One small indexed read when none is due.
 */
export const settlePinatasJob = defineJob({
	name: "settle-pinatas",
	run: async (ctx) => {
		const settled = await settlePinatas(new Date(), ctx.signal);
		if (settled > 0) {
			ctx.log("settled piñatas", { settled });
		}
		return { settled };
	},
	schedule: "* * * * *",
});

export const economyGameJobs: Job[] = [settlePinatasJob];

// Game domain: server-admin — scheduled jobs (aggregated by apps/server/src/jobs/pkg-game.ts).
import { defineJob, type Job } from "../../../jobs/types";
import { purgeEndedIpBans } from "./ip-bans";
import { SERVER_WATCH_JOB, watchServers } from "./server-watch";

const ipBansPurge = defineJob({
	name: "ip-bans-purge",
	resume: true,
	run: async ({ log }) => {
		const deleted = await purgeEndedIpBans();
		if (deleted > 0) {
			log(`deleted ${deleted} ended IP bans`);
		}
		return { deleted };
	},
	schedule: "25 4 * * *",
});

/**
 * Game servers that stopped reporting, restarted without a planned stop, or
 * are close to the engine's entity limit: a game alert each and one post in
 * the staff channel (server-watch.ts).
 */
const serverWatch = defineJob({
	name: SERVER_WATCH_JOB,
	run: async () => await watchServers(),
	schedule: "* * * * *",
	timeoutMs: 2 * 60_000,
});

export const serverAdminGameJobs: Job[] = [ipBansPurge, serverWatch];

// The mission pools of the game servers (titantf/titan#1488) and the goal
// contracts of Slender Fortress (titantf/titan#1732).
import { seedSlenderGoalsOnce } from "../services/game/quests-law/slender-goals";
import { importMissionPoolOnce } from "../services/servers/mission-pools/import";
import { defineJob, type Job } from "./types";

/**
 * Makes the first mission pool for all servers at the first deploy
 * (services/servers/mission-pools/import.ts), a single marker read after that.
 */
const importMissionPoolJob = defineJob({
	name: "mission-pool-import",
	async run(ctx) {
		const result = await importMissionPoolOnce(ctx.startedAt);
		if (result) {
			ctx.log("mission pool for all servers made", { ...result });
		}
		return result;
	},
	runOnStart: true,
	schedule: "23 * * * *",
});

/** Adds the Slender goal contracts at the first deploy (slender-goals.ts). */
const slenderGoalsJob = defineJob({
	name: "slender-goals",
	async run(ctx) {
		const result = await seedSlenderGoalsOnce();
		if (result) {
			ctx.log("Slender goal contracts added", { ...result });
		}
		return result;
	},
	runOnStart: true,
	schedule: "29 * * * *",
});

export const missionPoolJobs: readonly Job[] = [
	importMissionPoolJob,
	slenderGoalsJob,
];

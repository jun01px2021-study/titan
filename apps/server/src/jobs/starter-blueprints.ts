import { giveStarterBlueprintsOnce } from "../services/blueprints/starter";
import { defineJob } from "./types";

/**
 * A craft takes a blueprint since #1895: every player with a custom weapon gets
 * one for a Weapon Repair Kit. Runs until it finishes once (a marker in
 * `data_migrations`), and waits until the blueprint is in the catalog; after
 * that every run is a single read.
 */
export const starterBlueprintsJob = defineJob({
	name: "starter-blueprints",
	async run(ctx) {
		const report = await giveStarterBlueprintsOnce();
		if (report) {
			ctx.log("gave a blueprint to players with a custom weapon", {
				...report,
			});
		}
		return report ?? { idle: true };
	},
	runOnStart: true,
	schedule: "*/10 * * * *", // until it has run once
	timeoutMs: 15 * 60_000,
});

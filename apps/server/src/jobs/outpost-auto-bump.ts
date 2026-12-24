// Auto-bump on the Outpost (#1368). Registered in ./pkg-market.ts.
import { runAutoBumps } from "../services/market/outpost-auto-bump";
import { defineJob } from "./types";

/**
 * Every minute: listings of Titan+ members with auto-bump on go back to the
 * top once their cooldown has passed. A repeated run changes nothing.
 */
export const outpostAutoBumpJob = defineJob({
	name: "outpost-auto-bump",
	async run(ctx) {
		const result = await runAutoBumps(new Date());
		ctx.log("auto-bumped listings", result);
		return result;
	},
	schedule: "* * * * *",
});

import { fixTitaniumDropRanks } from "../services/inventory/drop-ranks";
import { defineJob } from "./types";

/**
 * Iconic came in below Titanium (#299): Titanium rows of the drops feed from
 * before that move up one place. At a deploy and once an hour, for rows the old
 * release wrote while the new one started. One small index read when there is
 * nothing to do; feed rows expire after 90 days, so this job can go after that.
 */
export const dropRanksJob = defineJob({
	name: "titanium-drop-ranks",
	async run(ctx) {
		const moved = await fixTitaniumDropRanks();
		if (moved > 0) {
			ctx.log("moved Titanium rows of the drops feed above Iconic", { moved });
		}
		return { moved };
	},
	runOnStart: true,
	schedule: "49 * * * *",
});

// Scheduled jobs of the inventory package that finish once: each leaves a
// marker in `data_migrations`, and every run after that is a single read.
import { givePlaytimeLooksOnce } from "../services/flair/playtime-looks";
import { moveStarredTagsOnce } from "../services/inventory/name-tag-release";
import { switchItemRulesOnce } from "../services/inventory/staff-items/switch-item-rules";
import { switchItemsOnOnce } from "../services/inventory/staff-items/switch-items-on";
import { defineJob } from "./types";

/**
 * Eight shop items made with every trade switch off by the old default get
 * them on (#530), each with its item history row. Runs until it finishes once
 * (a marker in `data_migrations`), so a switch the owner turns off later stays
 * off; after that every run is a single read.
 */
export const switchItemsOnJob = defineJob({
	name: "switch-items-on",
	async run(ctx) {
		const report = await switchItemsOnOnce();
		if (report) {
			ctx.log("turned on the trade switches of shop items", { ...report });
		}
		return report ?? { done: true };
	},
	runOnStart: true,
	schedule: "37 * * * *", // hourly until it has run once
});

/**
 * Nine items get the trade switches that fit how players get them (#2019),
 * each with its item history row. Runs until it finishes once, like the job
 * above; an item that is not as expected is left alone and is in the log.
 */
export const switchItemRulesJob = defineJob({
	name: "switch-item-rules",
	async run(ctx) {
		const report = await switchItemRulesOnce();
		if (report) {
			ctx.log("changed the trade switches of items", { ...report });
		}
		return report ?? { done: true };
	},
	runOnStart: true,
	schedule: "39 * * * *", // hourly until it has run once
});

/**
 * Looks that hours on Titan servers gave, sold in the Shop since #438: every
 * player who had the hours by then keeps them. Runs until it finishes once (a
 * marker in `data_migrations`); after that every run is a single read.
 */
export const playtimeLooksJob = defineJob({
	name: "playtime-looks",
	async run(ctx) {
		const report = await givePlaytimeLooksOnce();
		if (report) {
			ctx.log("gave the play time looks to players who had the hours", {
				...report,
			});
		}
		return report ?? { done: true };
	},
	runOnStart: true,
	schedule: "43 * * * *", // hourly until it has run once
});

/**
 * Name tags made for after the name (a "*" in the item name) that are still
 * worn before it move to the slot after the name (#231), when that slot of the
 * preset is empty. Runs until it finishes once (a marker in `data_migrations`),
 * so a tag a player puts back in front stays there; after that every run is a
 * single read.
 */
export const starredNameTagsJob = defineJob({
	name: "starred-name-tags",
	async run(ctx) {
		const result = await moveStarredTagsOnce({ signal: ctx.signal });
		if (result) {
			ctx.log("moved starred name tags to the slot after the name", {
				...result,
			});
		}
		return result ?? { done: true };
	},
	runOnStart: true,
	schedule: "31 * * * *", // hourly until it has run once
});

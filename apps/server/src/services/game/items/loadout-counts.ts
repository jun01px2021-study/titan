// `items.loadout.count` (#1911): what a player's Strange loadout items counted
// since the plugin's last send, as one total per item and kind: Strange Parts,
// and what a Sapper, a watch or a hat counts by itself. An
// x1000 mission has thousands of robots, so they never come one by one. Kills
// on players come with `maps.kills` (../maps/loadout-kills.ts), and both add
// to the same document of a player and weapon, in the event's own transaction:
// one event counts once however often it is sent.
import { OWN_COUNTERS } from "@hype/contracts/strange-counters";
import { STRANGE_PARTS } from "@hype/contracts/strange-parts";
import { Tf2LoadoutKillsModel } from "@hype/db";
import { itemsLoadoutCount } from "@hype/game-contract";

import { playPaysNothing } from "../core/idle-server";
import { registerEvent } from "../core/registry";
import { ownerOf } from "./common";

/** What an item can count; another kind a newer plugin sends is left out. */
const COUNTED: ReadonlySet<number> = new Set([
	...OWN_COUNTERS,
	...STRANGE_PARTS.map((part) => part.type),
]);

export function registerLoadoutCountEvent(): void {
	registerEvent(itemsLoadoutCount, async (ctx, { counts }, session) => {
		const { userId } = ownerOf(ctx);
		// The same rule as for kills: Titan's own servers, and not the idle ones.
		if (ctx.server.trust !== "official" || playPaysNothing(ctx.server)) {
			return { counted: 0 };
		}
		const rows = counts.filter(({ type }) => COUNTED.has(type));
		if (rows.length > 0) {
			await Tf2LoadoutKillsModel.bulkWrite(
				rows.map(({ add, defindex, type }) => ({
					updateOne: {
						filter: { defindex, userId },
						update: { $inc: { [`counts.${type}`]: add } },
						upsert: true,
					},
				})),
				{ session }
			);
		}
		return { counted: rows.reduce((sum, { add }) => sum + add, 0) };
	});
}

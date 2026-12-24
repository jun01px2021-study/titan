// Blueprint drops (#1895): a roll of its own on top of what the play timer
// (./loot.ts) and a finished MvM mission give, so nothing that dropped before
// drops less. How often, and which one: @hype/contracts/blueprint-items.
//
// To count them: `economy.loot` events with `extra.blueprint` (the timer) and
// `mvm.mission.complete` events with `extra.blueprints` (missions).
import {
	BLUEPRINT_DROPS,
	BLUEPRINT_ITEMS,
} from "@hype/contracts/blueprint-items";
import { ProfileModel, StoreItemModel } from "@hype/db";
import { pickWeighted, randomInt } from "@hype/db/lib/fair";

import type { EventCtx } from "../core/registry";
import type { ObjectId } from "../core/types";

/**
 * A blueprint one time in `oneIn`, else null. Also null while the catalog does
 * not have the picked one.
 */
export async function rollBlueprint(
	ctx: Pick<EventCtx, "session">,
	oneIn: number
) {
	if (randomInt(0, oneIn) !== 0) {
		return null;
	}
	const { legacyId } = pickWeighted(BLUEPRINT_ITEMS, ({ weight }) => weight);
	return await StoreItemModel.findOne(
		{ legacyId, retiredAt: null },
		{ name: 1, quality: 1 },
		{ session: ctx.session }
	).lean();
}

/** The roll of 20 minutes of play. */
export const rollTimerBlueprint = (
	ctx: Pick<EventCtx, "session">,
	weekend: boolean
) => rollBlueprint(ctx, BLUEPRINT_DROPS.timer[weekend ? "weekend" : "weekday"]);

export interface MissionBlueprint {
	name: string;
	quality: string;
	steamId: string;
}

/**
 * One roll for each player a finished mission paid its bonus, so the rules of
 * the bonus are the rules of the drop: a ranked run, at least half of its
 * waves, once per run and a few times a day.
 */
export async function dropMissionBlueprints(
	ctx: Pick<EventCtx, "rewards" | "session">,
	steamIds: Iterable<string>,
	oneIn: number = BLUEPRINT_DROPS.mission
): Promise<MissionBlueprint[]> {
	const drops: MissionBlueprint[] = [];
	for (const steamId of steamIds) {
		// biome-ignore lint/performance/noAwaitInLoops: grants are ordered inside one transaction
		const item = await rollBlueprint(ctx, oneIn);
		const profile = item
			? await ProfileModel.findOne(
					{ steamId },
					{ userId: 1 },
					{ session: ctx.session }
				).lean<{ userId?: ObjectId }>()
			: null;
		if (!(item && profile?.userId)) {
			continue;
		}
		await ctx.rewards.grant(
			profile.userId,
			[{ itemRef: String(item._id), kind: "item", qty: 1 }],
			{ reason: "loot:mission" }
		);
		drops.push({
			name: item.name,
			quality: item.quality ?? "Common",
			steamId,
		});
	}
	return drops;
}

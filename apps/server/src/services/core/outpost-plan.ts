// What Titan+ changes on the Outpost for one player: how many listings of a
// kind they can have open, and whether auto-bump may run (#1368). Only a
// running Titan+ counts, not a staff role.
import { maxOpenListings } from "@hype/contracts/outpost-limits";
import { ProfileModel } from "@hype/db";
import type { ClientSession } from "mongoose";

import { isPlusActive } from "./badges";
import type { BanParty } from "./bans";

export interface OutpostPlan {
	maxOpen: number;
	plus: boolean;
}

export async function outpostPlan(
	userId: BanParty["userId"],
	now: Date,
	session?: ClientSession
): Promise<OutpostPlan> {
	const profile = await ProfileModel.findOne(
		{ userId },
		{ plusUntil: 1 },
		session ? { session } : {}
	).lean<{ plusUntil?: Date | null }>();
	const plus = isPlusActive(profile?.plusUntil, now);
	return { maxOpen: maxOpenListings(plus), plus };
}

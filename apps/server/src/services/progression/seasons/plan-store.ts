// The settings staff saved for a season (#534), or null: then everything about
// it is automatic. Written by ./plan-admin.ts alone.
import type { SeasonGoalAmounts } from "@hype/contracts/season-goal";
import type { SeasonBoss } from "@hype/contracts/season-plans";
import { type mongoose, SeasonPlanModel } from "@hype/db";

export interface SeasonPlanLean {
	boss?: SeasonBoss | null;
	goals?: SeasonGoalAmounts | null;
	name?: string | null;
	number: number;
}

export async function seasonPlan(
	number: number,
	session?: mongoose.ClientSession
): Promise<SeasonPlanLean | null> {
	return await SeasonPlanModel.findOne(
		{ number },
		{ _id: 0, boss: 1, goals: 1, name: 1, number: 1 },
		session ? { session } : {}
	).lean<SeasonPlanLean>();
}

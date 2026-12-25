// The boss of the season running at `now` (#534), for the bootstrap section
// `seasonal` of the game servers. `any` until staff pick one.
import type { SeasonBoss } from "@hype/contracts/season-plans";

import { seasonPlan } from "./plan-store";
import { seasonAtTime } from "./seasons";

export async function seasonBossAt(now: Date): Promise<SeasonBoss> {
	const season = await seasonAtTime(now);
	const plan = season ? await seasonPlan(season.number) : null;
	return plan?.boss ?? "any";
}

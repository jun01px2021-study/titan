// Zod shape of the campaign contract editor (`FactorySetDetail`), for the API
// documentation. In a file of its own, so pages that read the types load no zod.
import { z } from "zod";

import type { FactorySetDetail } from "./challenge-factory";
import { CHALLENGE_COMPLETIONS } from "./challenges";

const rewardSchema = z.object({
	image: z.string(),
	itemId: z.string(),
	name: z.string(),
	quality: z.string(),
	quantity: z.number().int(),
	type: z.string(),
});

const goalSchema = z.object({
	code: z.string(),
	lawModuleId: z.string(),
	map: z.string(),
	name: z.string(),
	parameters: z.string(),
	points: z.number().int(),
});

const stepSchema = z.object({
	completion: z.enum(CHALLENGE_COMPLETIONS).nullable(),
	description: z.string(),
	finished: z.number().int(),
	goals: z.array(goalSchema),
	id: z.string(),
	name: z.string(),
	opensAfterHours: z.number().int().nullable(),
	rewards: z.array(rewardSchema),
});

export const factorySetDetailSchema = z.object({
	description: z.string(),
	id: z.string(),
	isRoot: z.boolean(),
	name: z.string(),
	newPlayersOnly: z.boolean(),
	rewardRequirement: z.number().int(),
	rewards: z.array(rewardSchema),
	steps: z.array(stepSchema),
	version: z.string(),
}) satisfies z.ZodType<FactorySetDetail>;

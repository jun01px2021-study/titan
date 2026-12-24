// The wear of a weapon (./weapon-wear) as the API sends it. In a file of its own,
// so the pages that draw the wear do not load zod.
import { z } from "zod";

import type { WeaponWear } from "./weapon-wear";

export const weaponWearSchema = z.object({
	/** Durability left; 0 only for a broken weapon, over `max` for a reinforced one. */
	left: z.number().int().min(0),
	/** Full durability. */
	max: z.number().int().min(1),
	/** TF2's wear name ("Field-Tested"), "Broken" or "Reinforced". */
	name: z.string(),
	/** 0 to 200; a weapon with any durability left shows at least 1. */
	percent: z.number().int().min(0).max(200),
}) satisfies z.ZodType<WeaponWear>;

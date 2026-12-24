// The sponsor of a daily contract, as pages show it (titantf/titan#174). A
// file of its own, so the hub and the daily pool can use it without the rest
// of sponsored quests.
import { z } from "zod";

export const questSponsorSchema = z.object({
	/** What each player who finishes it is paid, in cents. */
	cents: z.number().int().min(0),
	/** The sponsor's own page on this site. */
	href: z.string(),
	name: z.string(),
});
export type QuestSponsor = z.infer<typeof questSponsorSchema>;

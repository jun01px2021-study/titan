/** What staff set for contracts: how one plays in game, and the limits. */
import { z } from "zod";

import {
	COMMUNITY_MULTIPLIER_LIMIT,
	COMMUNITY_MULTIPLIER_STEP,
} from "./community-rewards";
import { EntryFeeSchema } from "./contract-entry-fee";
import { ClassTierSchema, ContractCategorySchema } from "./contracts-hub";

/**
 * `GET/PUT /api/progression/admin/contracts/:id/meta`: how a contract plays
 * in game (staff). A rank belongs to class contracts only.
 */
export const contractMetaSchema = z
	.object({
		/** NPC giver shown in the ConTracker. */
		author: z.string().trim().max(64),
		category: ContractCategorySchema,
		/** Taken once when a player takes it. Null: free. Left out: unchanged. */
		entryFee: EntryFeeSchema.nullable().optional(),
		/** Difficulty stars, 0 to 5. */
		level: z.number().int().min(0).max(5),
		/** Player level needed to accept, 0 for none. */
		minLevel: z.number().int().min(0).max(1000),
		/** Score contracts: the CP goal. 0 makes it a task contract. */
		scoreGoal: z.number().int().min(0).max(1_000_000_000),
		tier: ClassTierSchema.nullable(),
		/** From acceptance to the deadline: 1 minute to 365 days. */
		timeLimitSeconds: z
			.number()
			.int()
			.min(60)
			.max(365 * 86_400),
	})
	.refine((meta) => meta.tier === null || meta.category === "class", {
		message: "Only class contracts have a rank.",
		path: ["tier"],
	});
export type ContractMeta = z.infer<typeof contractMetaSchema>;

const communityMultiplierSchema = z
	.number()
	.min(1)
	.max(COMMUNITY_MULTIPLIER_LIMIT)
	.multipleOf(COMMUNITY_MULTIPLIER_STEP);

/** `GET/PUT /api/progression/admin/contracts/config`: staff tunables. */
export const contractsSettingsSchema = z.object({
	/**
	 * The range a new community week rolls its reward multiplier from (#148).
	 * A week that has started keeps what it rolled.
	 */
	communityMultiplierMax: communityMultiplierSchema,
	communityMultiplierMin: communityMultiplierSchema,
	/** Contracts a player may run at once (#1858). */
	places: z.number().int().min(1).max(8),
	/** The same with Titan+. Never fewer than `places` count. */
	placesPlus: z.number().int().min(1).max(8),
	/** Side contracts a player may start per UTC day. */
	sidePerDay: z.number().int().min(0).max(100),
});
export type ContractsSettings = z.infer<typeof contractsSettingsSchema>;

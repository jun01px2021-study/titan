// The zod shapes of the art jigsaws (#301), apart from ./art-pieces so that
// page bundles need no zod.
import { z } from "zod";

import type { ArtFinishResult, ArtProgress, ArtState } from "./art-pieces";

const count = z.number().int().min(0);

const artProgressSchema = z.object({
	finished: count.describe("How many times the player finished this artwork"),
	id: z.string(),
	pieces: z.array(
		z.object({
			copies: count.describe("All copies in the player's inventory"),
			free: count.describe(
				"Copies the finish button may use: not a favourite, gift wrapped or in an open trade"
			),
			number: z.number().int().min(1),
		})
	),
}) satisfies z.ZodType<ArtProgress>;

export const artStateSchema = z.object({
	artworks: z.array(artProgressSchema),
}) satisfies z.ZodType<ArtState>;

export const artFinishSchema = artProgressSchema.extend({
	item: z.object({
		copyId: z
			.string()
			.nullable()
			.describe(
				"The artwork the last finish made, null when the player no longer has it"
			),
		itemId: z.string(),
	}),
	repeated: z
		.boolean()
		.describe("The artwork was already made by an earlier press"),
	xp: count,
}) satisfies z.ZodType<ArtFinishResult>;

/** The body of a finish. */
export const artFinishRequestSchema = z.object({
	finished: count.describe(
		"How many times the page says the player finished it before this press, so pressing twice makes one"
	),
});

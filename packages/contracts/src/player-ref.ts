/**
 * The player on a board or a list as the API documents it: `PlayerRef`
 * (./stats). Every response that carries one uses this schema, so the API
 * reference shows the card once, with all its parts (#2175).
 */
import { z } from "zod";

import { flairLoadoutSchema } from "./flair";
import type { PlayerRef } from "./stats";
import { nameTagsSchema, titleRefSchema } from "./titles";

const tagChip = { color: z.string(), name: z.string(), tag: z.string() };

export const playerRefSchema = z
	.object({
		avatar: z.string(),
		birthday: z
			.boolean()
			.optional()
			.describe("True on their birthday, in their own time zone"),
		contributor: z
			.object({
				repos: z.array(z.object({ commits: z.number(), repo: z.string() })),
			})
			.nullable()
			.optional()
			.describe("The Contributor mark; null or absent for everyone else"),
		faction: z
			.object(tagChip)
			.nullable()
			.optional()
			.describe(
				"The player's faction tag chip; null or absent when in no faction"
			),
		flair: flairLoadoutSchema.nullable().optional(),
		guild: z
			.object({ ...tagChip, emblem: z.string().optional() })
			.nullable()
			.optional()
			.describe("The player's guild tag chip; null or absent when in no guild"),
		name: z.string(),
		nameColor: z.string(),
		steamId: z.string(),
		tags: nameTagsSchema
			.nullable()
			.optional()
			.describe("The name tags they wear; absent when none is worn"),
		title: titleRefSchema
			.nullable()
			.optional()
			.describe("The title they hold right now; absent without one"),
	} satisfies Record<keyof PlayerRef, z.ZodType>)
	.meta({ id: "PlayerRef" }) satisfies z.ZodType<PlayerRef>;

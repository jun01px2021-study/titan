/**
 * Pages in a text (#1757): the requests and answers of
 * GET /api/social/page-cards and GET /api/social/mention-search. The kinds and
 * limits live in ./page-mentions (zod-free, for the editors).
 */
import { z } from "zod";

import {
	PAGE_CARDS_MAX,
	PAGE_KIND_LIST,
	PAGE_QUERY_MAX,
	type PageKind,
	type PageTarget,
	pageKey,
	pageOfKey,
} from "./page-mentions";

const pageKindSchema = z.enum(PAGE_KIND_LIST as [PageKind, ...PageKind[]]);
const targetShape = { kind: pageKindSchema, ref: z.string() };

/** `giveaway:12,shop:42` as pages, each once; what is no page is left out. */
export function readPageKeys(keys: string): PageTarget[] {
	const found = new Map<string, PageTarget>();
	for (const key of keys.split(",")) {
		const page = pageOfKey(key);
		if (page && found.size < PAGE_CARDS_MAX) {
			found.set(pageKey(page), page);
		}
	}
	return [...found.values()];
}

export const pageCardsQuerySchema = z.object({
	pages: z
		.string()
		.max(PAGE_CARDS_MAX * 64)
		.describe("The pages as `kind:ref`, comma-separated: `giveaway:12`."),
});

const shownPageSchema = z.object({
	...targetShape,
	action: z.string(),
	facts: z.array(
		z.object({
			cents: z.number().int().optional(),
			label: z.string(),
			value: z.string(),
		})
	),
	guild: z.object({ color: z.string(), emblem: z.string() }).optional(),
	href: z.string(),
	image: z.string().nullable(),
	item: z
		.object({
			fn: z.string(),
			id: z.string(),
			image: z.string(),
			name: z.string(),
			quality: z.string(),
			type: z.string(),
		})
		.nullable(),
	progress: z
		.object({ done: z.number().int(), goal: z.number().int() })
		.nullable(),
	state: z.literal("shown"),
	time: z
		.object({ at: z.string(), label: z.enum(["Ends", "Opens", "Starts"]) })
		.nullable(),
	title: z.string(),
});

export const pageCardsResponseSchema = z.object({
	cards: z.array(
		z.union([
			shownPageSchema,
			z.object({ ...targetShape, state: z.enum(["closed", "gone"]) }),
		])
	),
});

export const pageSearchQuerySchema = z.object({
	kind: pageKindSchema
		.optional()
		.describe("Only this kind; an empty `q` then lists the first ones."),
	q: z.string().trim().max(PAGE_QUERY_MAX).default(""),
});

export const pageSearchResponseSchema = z.object({
	groups: z.array(
		z.object({
			items: z.array(
				z.object({
					...targetShape,
					description: z.string(),
					image: z.string().nullable(),
					item: z.object({ quality: z.string(), type: z.string() }).nullable(),
					title: z.string(),
				})
			),
			kind: pageKindSchema,
			title: z.string(),
		})
	),
});

export type PageCardsResponse = z.infer<typeof pageCardsResponseSchema>;
export type PageSearchResponse = z.infer<typeof pageSearchResponseSchema>;

// The zod schemas of a contracts hub view (./contracts-hub-view has its values,
// without zod, for the pages).
import { z } from "zod";

import {
	ANY,
	HUB_CLASSES,
	HUB_FACETS,
	HUB_KINDS,
	HUB_LAYOUTS,
	HUB_LEVELS,
	HUB_REWARDS,
	HUB_SORTS,
	HUB_STATUSES,
	HUB_TIERS,
	HUB_TIMES,
	HUB_TRACK,
	MAX_NAME,
	MAX_NAMES,
	MAX_Q,
} from "./contracts-hub-view";

/** Game modes and maps come from the rules: free text, kept short. */
const nameList = z.array(z.string().trim().toLowerCase().min(1).max(MAX_NAME));

export const HubViewSchema = z.object({
	cls: z.array(z.enum([...HUB_CLASSES, ANY])),
	kind: z.array(z.enum(HUB_KINDS)),
	/** Left out by a page opened before the switch existed. */
	layout: z.enum(HUB_LAYOUTS).default("grid"),
	level: z.array(z.enum(HUB_LEVELS)),
	map: nameList.max(MAX_NAMES),
	mode: nameList.max(MAX_NAMES),
	q: z.string().trim().max(MAX_Q),
	reward: z.array(z.enum(HUB_REWARDS)),
	sort: z.enum(HUB_SORTS),
	status: z.array(z.enum(HUB_STATUSES)),
	tier: z.array(z.enum(HUB_TIERS)),
	time: z.array(z.enum(HUB_TIMES)),
	track: z.array(z.enum(HUB_TRACK)),
});
export type HubView = z.infer<typeof HubViewSchema>;

/** One value of a facet and how many contracts it would show. */
export const HubFacetValueSchema = z.object({
	count: z.number().int().min(0),
	value: z.string(),
});
export type HubFacetValue = z.infer<typeof HubFacetValueSchema>;

/** What the API did with the view: the ids in order and the chip counts. */
export const HubViewResultSchema = z.object({
	/** Per facet, every value the player's contracts have, and the selected ones. */
	facets: z.record(z.enum(HUB_FACETS), z.array(HubFacetValueSchema)),
	filter: HubViewSchema,
	/** The matching contracts, in the sort order. */
	ids: z.array(z.string()),
	/** All contracts before the filters. */
	total: z.number().int().min(0),
});
export type HubViewResult = z.infer<typeof HubViewResultSchema>;
export type HubFacets = HubViewResult["facets"];

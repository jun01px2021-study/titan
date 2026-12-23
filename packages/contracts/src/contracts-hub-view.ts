/**
 * Filters and sorting of the contracts hub (`GET /api/progression/hub?...`).
 * A view is a set of facets (OR inside a facet, AND across facets), a text
 * search and a sort. It lives in the page URL as short comma lists, the API
 * applies it (./contracts-hub-filter.ts) and `PUT /api/progression/hub/view`
 * remembers the last one per player. Only type imports from ./contracts-hub:
 * that file uses the schemas below.
 */
import { z } from "zod";

import { CLASS_TIERS, CONTRACT_CATEGORIES } from "./contract-time";
import type { ContractKind, RewardKind, TfClassName } from "./contracts-hub";

export const HUB_TRACK = ["tracked", "untracked"] as const;
/**
 * new: on the board or locked. active: running (late included). ready:
 * done, waiting for the claim. claimed: paid out. ended: expired, dropped or
 * overdue.
 */
export const HUB_STATUSES = [
	"new",
	"active",
	"ready",
	"claimed",
	"ended",
] as const;
export type HubStatus = (typeof HUB_STATUSES)[number];
export const HUB_KINDS = [
	...CONTRACT_CATEGORIES,
	"quest",
	"challenge",
] as const satisfies readonly ContractKind[];
/** campaign: a Market contract of a campaign pack (#1627). */
export const HUB_FROM = ["campaign"] as const;
export const HUB_CLASSES = [
	"scout",
	"soldier",
	"pyro",
	"demoman",
	"heavy",
	"engineer",
	"medic",
	"sniper",
	"spy",
] as const satisfies readonly TfClassName[];
/** Any class, mode or map: the contract does not ask for one. */
export const ANY = "any";
export const HUB_REWARDS = [
	"credits",
	"gems",
	"item",
	"xp",
	"battlepassXp",
	"luckycoins",
	"plus",
] as const satisfies readonly RewardKind[];
export const HUB_LEVELS = ["1", "2", "3", "4", "5"] as const;
/** Class contract ranks, and the HARD quests. */
export const HUB_TIERS = [...CLASS_TIERS, "hard"] as const;
/** event: an event pack. timed: runs on a clock. none: no time limit. */
export const HUB_TIMES = ["event", "timed", "none"] as const;
export const HUB_SORTS = [
	"board",
	"progress",
	"newest",
	"ending",
	"reward",
	"difficulty",
	"az",
] as const;
export type HubSort = (typeof HUB_SORTS)[number];
/**
 * How the page draws the cards (#990): cards side by side, one stack to turn,
 * or a compact list. Saved with the view, but never a filter.
 */
export const HUB_LAYOUTS = ["grid", "stack", "list"] as const;
export type HubLayout = (typeof HUB_LAYOUTS)[number];

export const HUB_FACETS = [
	"track",
	"status",
	"kind",
	"from",
	"cls",
	"mode",
	"map",
	"reward",
	"level",
	"tier",
	"time",
] as const;
export type HubFacet = (typeof HUB_FACETS)[number];

const MAX_Q = 100;
const MAX_NAME = 64;
const MAX_NAMES = 20;

/** Game modes and maps come from the rules: free text, kept short. */
const nameList = z.array(z.string().trim().toLowerCase().min(1).max(MAX_NAME));

export const HubViewSchema = z.object({
	cls: z.array(z.enum([...HUB_CLASSES, ANY])),
	/** Left out by a page opened before the filter existed. */
	from: z.array(z.enum(HUB_FROM)).default([]),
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

/** Open work first: what the page shows with no filter. */
export const DEFAULT_STATUS: readonly HubStatus[] = ["new", "active", "ready"];

export const DEFAULT_VIEW: HubView = {
	cls: [],
	from: [],
	kind: [],
	layout: "grid",
	level: [],
	map: [],
	mode: [],
	q: "",
	reward: [],
	sort: "board",
	status: [...DEFAULT_STATUS],
	tier: [],
	time: [],
	track: [],
};

type QueryValue = string | string[] | null | undefined;
export type QueryInput = URLSearchParams | Readonly<Record<string, QueryValue>>;

const read = (input: QueryInput, key: string): string | null => {
	const value: QueryValue =
		input instanceof URLSearchParams ? input.get(key) : input[key];
	const one = Array.isArray(value) ? value[0] : value;
	return typeof one === "string" ? one : null;
};

const listOf = (raw: string | null): string[] =>
	raw === null
		? []
		: raw
				.split(",")
				.map((part) => part.trim())
				.filter(Boolean);

/** Known values only, once each, in the canonical order. */
const pickAll = <T extends string>(
	raw: string | null,
	allowed: readonly T[]
): T[] => {
	const asked = new Set(listOf(raw).map((part) => part.toLowerCase()));
	return allowed.filter((value) => asked.has(value.toLowerCase()));
};

const names = (raw: string | null): string[] =>
	[
		...new Set(
			listOf(raw)
				.map((part) => part.toLowerCase().slice(0, MAX_NAME))
				.filter(Boolean)
		),
	]
		.sort()
		.slice(0, MAX_NAMES);

/** Old links: `show=open|ready|done` before the status facet existed. */
const LEGACY_SHOW: Record<string, readonly HubStatus[]> = {
	done: ["claimed", "ended"],
	open: DEFAULT_STATUS,
	ready: ["ready"],
};

function statusFrom(input: QueryInput): HubStatus[] {
	const raw = read(input, "status");
	if (raw === null) {
		const show = read(input, "show");
		const legacy = show === null ? undefined : LEGACY_SHOW[show];
		return [...(legacy ?? DEFAULT_STATUS)];
	}
	return raw === ANY ? [] : pickAll(raw, HUB_STATUSES);
}

/** True when the URL carries any part of a view (else the saved one applies). */
export function hasViewParams(input: QueryInput): boolean {
	return ["q", "sort", "layout", "show", ...HUB_FACETS].some(
		(key) => read(input, key) !== null
	);
}

/** Read a view from query params. Unknown values drop out, never fail. */
export function viewFromQuery(input: QueryInput): HubView {
	const layout = read(input, "layout");
	const sort = read(input, "sort");
	return {
		cls: pickAll(read(input, "cls"), [...HUB_CLASSES, ANY]),
		from: pickAll(read(input, "from"), HUB_FROM),
		kind: pickAll(read(input, "kind"), HUB_KINDS),
		layout: HUB_LAYOUTS.find((l) => l === layout) ?? DEFAULT_VIEW.layout,
		level: pickAll(read(input, "level"), HUB_LEVELS),
		map: names(read(input, "map")),
		mode: names(read(input, "mode")),
		q: (read(input, "q") ?? "").trim().slice(0, MAX_Q),
		reward: pickAll(read(input, "reward"), HUB_REWARDS),
		sort: HUB_SORTS.find((s) => s === sort) ?? DEFAULT_VIEW.sort,
		status: statusFrom(input),
		tier: pickAll(read(input, "tier"), HUB_TIERS),
		time: pickAll(read(input, "time"), HUB_TIMES),
		track: pickAll(read(input, "track"), HUB_TRACK),
	};
}

const sameList = (a: readonly string[], b: readonly string[]): boolean =>
	a.length === b.length && a.every((value) => b.includes(value));

/**
 * The query string of a view, defaults left out (the default view is ""),
 * keys in a fixed order so equal views give equal strings.
 */
export function viewToQuery(view: HubView): string {
	const clean = viewFromQuery(rawQuery(view));
	return rawQuery(clean).toString();
}

function rawQuery(view: HubView): URLSearchParams {
	const query = new URLSearchParams();
	for (const facet of HUB_FACETS) {
		const values = view[facet];
		if (facet === "status") {
			if (!sameList(values, DEFAULT_STATUS)) {
				query.set("status", values.length > 0 ? values.join(",") : ANY);
			}
		} else if (values.length > 0) {
			query.set(facet, values.join(","));
		}
	}
	if (view.q.trim() !== "") {
		query.set("q", view.q.trim());
	}
	if (view.sort !== DEFAULT_VIEW.sort) {
		query.set("sort", view.sort);
	}
	if (view.layout !== DEFAULT_VIEW.layout) {
		query.set("layout", view.layout);
	}
	return query;
}

/** No filter, search or sort of the player's own. The layout is none of them. */
export const isDefaultView = (view: HubView): boolean =>
	viewToQuery({ ...view, layout: DEFAULT_VIEW.layout }) === "";

/** How many filters are on (each selected value, and the search). */
export function activeFilterCount(view: HubView): number {
	let count = view.q.trim() === "" ? 0 : 1;
	for (const facet of HUB_FACETS) {
		if (facet === "status") {
			count += sameList(view.status, DEFAULT_STATUS) ? 0 : 1;
		} else {
			count += view[facet].length;
		}
	}
	return count;
}

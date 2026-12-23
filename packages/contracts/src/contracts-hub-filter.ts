/**
 * Applies a hub view (./contracts-hub-view.ts) to the player's contracts:
 * which match, in what order, and the count on every filter chip. Pure: the
 * API answers with it, and the page runs the same code while a new answer is
 * on its way.
 */
import { fractionDone } from "./contract-time";
import type { HubContract } from "./contracts-hub";
import {
	boardOrder,
	type DisplayState,
	displayState,
	endsAtMs,
	isOpen,
} from "./contracts-hub-state";
import {
	ANY,
	HUB_CLASSES,
	HUB_FACETS,
	HUB_FROM,
	HUB_KINDS,
	HUB_LEVELS,
	HUB_REWARDS,
	HUB_STATUSES,
	HUB_TIERS,
	HUB_TIMES,
	HUB_TRACK,
	type HubFacet,
	type HubFacets,
	type HubSort,
	type HubStatus,
	type HubView,
	type HubViewResult,
} from "./contracts-hub-view";
import { describeRule } from "./law-words";

const STATUS_OF: Record<DisplayState, HubStatus> = {
	active: "active",
	claimed: "claimed",
	ended: "ended",
	late: "active",
	locked: "new",
	offered: "new",
	ready: "ready",
};

/** The card title: a one-task quest reads as its task, the rest by name. */
export function hubTitle(c: HubContract): string {
	const [first] = c.tasks;
	if (c.kind === "quest" && c.tasks.length === 1 && first) {
		return first.label ?? describeRule(first.rule, first.goal).sentence;
	}
	return c.name;
}

const lower = (value: string): string => value.trim().toLowerCase();
const unique = (values: string[]): string[] => [...new Set(values)];

/** Values a facet lists in a fixed order; the rest sort A to Z. */
const ORDER: Partial<Record<HubFacet, readonly string[]>> = {
	cls: [...HUB_CLASSES, ANY],
	from: HUB_FROM,
	kind: HUB_KINDS,
	level: HUB_LEVELS,
	reward: HUB_REWARDS,
	status: HUB_STATUSES,
	tier: HUB_TIERS,
	time: HUB_TIMES,
	track: HUB_TRACK,
};

/** What a contract is under each facet. */
function facetValues(
	c: HubContract,
	nowMs: number
): Record<HubFacet, string[]> {
	const filters = c.tasks.map((task) => task.rule.filter);
	const classes = unique(filters.flatMap((f) => f?.self?.classes ?? []));
	const modes = unique(
		filters.flatMap((f) => f?.gamemodes?.any ?? []).map(lower)
	).filter(Boolean);
	const maps = unique(
		filters.flatMap((f) => f?.maps?.any ?? []).map((m) => lower(m.pattern))
	).filter(Boolean);
	let time = "none";
	if (c.pack?.event) {
		time = "event";
	} else if (c.deadline !== null || c.timeLimitSeconds !== null) {
		time = "timed";
	}
	let tier: string[] = [];
	if (c.tier !== null) {
		tier = [c.tier];
	} else if (c.hard) {
		tier = ["hard"];
	}
	return {
		cls: classes.length > 0 ? classes : [ANY],
		from: c.campaign ? ["campaign"] : [],
		kind: [c.kind],
		level: c.level > 0 ? [String(Math.min(5, c.level))] : [],
		map: maps.length > 0 ? maps : [ANY],
		mode: modes.length > 0 ? modes : [ANY],
		reward: unique(c.rewards.map((r) => r.kind)),
		status: [STATUS_OF[displayState(c, nowMs)]],
		tier,
		time: [time],
		track: [c.pinned ? "tracked" : "untracked"],
	};
}

/** Everything the text search looks in, lower case. */
function searchText(c: HubContract): string {
	const parts = [hubTitle(c), c.name, c.description, c.author, c.kind];
	if (c.campaign) {
		parts.push("campaign", c.campaign.name);
	}
	if (c.pack) {
		parts.push(c.pack.group);
		for (const step of c.pack.steps) {
			parts.push(step.name ?? "", step.detail);
		}
	}
	for (const task of c.tasks) {
		parts.push(task.label ?? "", describeRule(task.rule, task.goal).sentence);
		const f = task.rule.filter;
		parts.push(...(f?.gamemodes?.any ?? []));
		parts.push(...(f?.maps?.any ?? []).map((m) => m.pattern));
	}
	return parts.join(" ").toLowerCase();
}

const SPACE = /\s+/;
const tokens = (q: string): string[] =>
	q.toLowerCase().split(SPACE).filter(Boolean);

const OBJECT_ID = /^[0-9a-f]{24}$/i;

/** When it started; a board card falls back to when its record was made. */
function startedMs(c: HubContract): number {
	if (c.startedAt !== null) {
		return new Date(c.startedAt).getTime();
	}
	return OBJECT_ID.test(c.id)
		? Number.parseInt(c.id.slice(0, 8), 16) * 1000
		: 0;
}

/** Bigger first, compared part by part: Plus, money, items, XP, coins. */
function rewardKey(c: HubContract, gemCents: number): number[] {
	const sum = (...kinds: string[]) =>
		c.rewards
			.filter((r) => kinds.includes(r.kind))
			.reduce((total, r) => total + r.amount, 0);
	return [
		sum("plus"),
		sum("credits") + sum("gems") * gemCents,
		sum("item"),
		sum("xp", "battlepassXp"),
		sum("luckycoins"),
	];
}

const TIER_RANK: Record<string, number> = Object.fromEntries(
	HUB_TIERS.map((tier, index) => [tier, tier === "hard" ? 1 : index + 1])
);

const compareKeys = (a: number[], b: number[]): number => {
	for (let i = 0; i < a.length; i += 1) {
		const diff = (a[i] ?? 0) - (b[i] ?? 0);
		if (diff !== 0) {
			return diff;
		}
	}
	return 0;
};

/** Sort key per contract: smaller comes first. Ties keep board order. */
function sortKey(
	sort: HubSort,
	c: HubContract,
	nowMs: number,
	gemCents: number
): number[] {
	switch (sort) {
		case "progress": {
			// Open work first; ready to claim counts as done.
			const state = displayState(c, nowMs);
			const done = state === "ready" ? 1 : fractionDone(c);
			return [isOpen(state) ? 0 : 1, -done];
		}
		case "newest":
			return [-startedMs(c)];
		case "ending":
			return [endsAtMs(c, displayState(c, nowMs)) ?? Number.POSITIVE_INFINITY];
		case "reward":
			return rewardKey(c, gemCents).map((part) => -part);
		case "difficulty":
			return [-c.level, -(TIER_RANK[c.tier ?? (c.hard ? "hard" : "")] ?? 0)];
		default:
			return [];
	}
}

function sorted(
	list: readonly HubContract[],
	sort: HubSort,
	nowMs: number,
	gemCents: number
): HubContract[] {
	const board = boardOrder(list, nowMs);
	if (sort === "board") {
		return board;
	}
	const rows = board.map((c, index) => ({
		c,
		index,
		key: sortKey(sort, c, nowMs, gemCents),
		title: sort === "az" ? hubTitle(c) : "",
	}));
	rows.sort(
		(a, b) =>
			(sort === "az"
				? a.title.localeCompare(b.title, "en", { sensitivity: "base" })
				: compareKeys(a.key, b.key)) || a.index - b.index
	);
	return rows.map((row) => row.c);
}

/**
 * What one gem is worth in credit cents when the reward sort weighs gems
 * against credits: what the shop pays for a gem (the server's
 * SELL_GEM_CREDIT_CENTS, which a server test keeps equal).
 */
export const HUB_GEM_CENTS = 30;

export interface ApplyOptions {
	/** What one gem is worth in credit cents, to weigh gem rewards. */
	gemCents?: number;
}

/** Facet values in display order: fixed lists first, the rest A to Z. */
function ordered(facet: HubFacet, values: Iterable<string>): string[] {
	const order = ORDER[facet];
	const list = [...new Set(values)];
	if (order) {
		return list.sort((a, b) => order.indexOf(a) - order.indexOf(b));
	}
	// "any" (no class, mode or map asked) goes last.
	const rank = (value: string) => (value === ANY ? 1 : 0);
	return list.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}

interface Row {
	c: HubContract;
	text: string;
	values: Record<HubFacet, string[]>;
}

/** Every value of one facet (seen or selected) and its count. */
function facetCounts(
	rows: readonly Row[],
	facet: HubFacet,
	selected: readonly string[],
	counted: (row: Row) => boolean
): { count: number; value: string }[] {
	const counts = new Map<string, number>();
	for (const value of [
		...rows.flatMap((row) => row.values[facet]),
		...selected,
	]) {
		counts.set(value, 0);
	}
	for (const row of rows.filter(counted)) {
		for (const value of row.values[facet]) {
			counts.set(value, (counts.get(value) ?? 0) + 1);
		}
	}
	return ordered(facet, counts.keys()).map((value) => ({
		count: counts.get(value) ?? 0,
		value,
	}));
}

/**
 * Filter, sort and count. The count on a chip is how many contracts it would
 * show with every other filter kept, so picking it never surprises.
 */
export function applyHubView(
	contracts: readonly HubContract[],
	view: HubView,
	nowMs: number,
	options: ApplyOptions = {}
): Omit<HubViewResult, "filter"> {
	const words = tokens(view.q);
	const rows: Row[] = contracts.map((c) => ({
		c,
		text: words.length > 0 ? searchText(c) : "",
		values: facetValues(c, nowMs),
	}));
	const textOk = (row: Row) => words.every((word) => row.text.includes(word));
	const facetOk = (row: Row, facet: HubFacet) => {
		const wanted: readonly string[] = view[facet];
		return (
			wanted.length === 0 ||
			row.values[facet].some((value) => wanted.includes(value))
		);
	};
	const facets = {} as HubFacets;
	for (const facet of HUB_FACETS) {
		facets[facet] = facetCounts(
			rows,
			facet,
			view[facet],
			(row) =>
				textOk(row) && HUB_FACETS.every((f) => f === facet || facetOk(row, f))
		);
	}
	const matching = rows
		.filter((row) => textOk(row) && HUB_FACETS.every((f) => facetOk(row, f)))
		.map((row) => row.c);
	return {
		facets,
		ids: sorted(
			matching,
			view.sort,
			nowMs,
			options.gemCents ?? HUB_GEM_CENTS
		).map((c) => c.id),
		total: contracts.length,
	};
}

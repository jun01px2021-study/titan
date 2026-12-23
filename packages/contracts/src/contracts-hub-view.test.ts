import { describe, expect, test } from "bun:test";

import type { HubContract, HubTask } from "./contracts-hub";
import { applyHubView, hubTitle } from "./contracts-hub-filter";
import {
	activeFilterCount,
	DEFAULT_VIEW,
	type HubView,
	hasViewParams,
	isDefaultView,
	viewFromQuery,
	viewToQuery,
} from "./contracts-hub-view";

const NOW = Date.parse("2026-12-19T12:00:00.000Z");
const at = (hours: number) => new Date(NOW + hours * 3_600_000).toISOString();

const task = (over: Partial<HubTask> = {}): HubTask => ({
	goal: 10,
	id: "t",
	label: null,
	progress: 0,
	rule: {
		filter: null,
		module: "kill",
		moduleClass: "count",
		moduleDescription: "Kill a player",
	},
	...over,
});

const card = (id: string, over: Partial<HubContract> = {}): HubContract => ({
	author: "Saxton Hale",
	claimedAt: null,
	completedAt: null,
	deadline: null,
	description: "",
	dropFeeCents: null,
	graceEndsAt: null,
	hard: false,
	id,
	kind: "job",
	lastProgressAt: null,
	lateFeeCents: 0,
	level: 0,
	lockedReason: null,
	mode: "tasks",
	name: id,
	offerEndsAt: null,
	pinned: false,
	playedSeconds: null,
	reportedByMe: false,
	reports: 0,
	rewards: [],
	score: 0,
	scoreGoal: 0,
	startedAt: null,
	status: "offered",
	tasks: [task()],
	tier: null,
	timeLimitSeconds: 86_400,
	...over,
});

const LIST: HubContract[] = [
	card("Sweeper", {
		level: 2,
		rewards: [{ amount: 2000, kind: "credits" }],
		startedAt: at(-5),
		status: "active",
		deadline: at(30),
		tasks: [task({ goal: 10, progress: 8 })],
	}),
	card("Pyro hunt", {
		kind: "quest",
		name: "",
		pinned: true,
		rewards: [{ amount: 5, kind: "gems" }],
		status: "active",
		tasks: [
			task({
				label: "Burn 25 players on Upward",
				rule: {
					filter: {
						gamemodes: { any: ["Payload"] },
						maps: { any: [{ match: "contains", pattern: "upward" }] },
						self: { classes: ["pyro"] },
					},
					module: "kill",
					moduleClass: "count",
					moduleDescription: "Kill a player",
				},
			}),
		],
		timeLimitSeconds: null,
	}),
	card("Rank S", {
		kind: "class",
		level: 4,
		offerEndsAt: at(2),
		rewards: [{ amount: 1, kind: "plus" }],
		tier: "s",
	}),
	card("Old", {
		claimedAt: at(-48),
		kind: "side",
		rewards: [{ amount: 100, kind: "xp" }],
		status: "rewarded",
	}),
	card("Event pack", {
		kind: "challenge",
		pack: {
			after: [],
			bonus: null,
			event: true,
			group: "Smissmas",
			image: null,
			ordered: false,
			steps: [],
		},
		status: "complete",
		timeLimitSeconds: null,
	}),
];

const view = (over: Partial<HubView>): HubView => ({
	...DEFAULT_VIEW,
	...over,
});
const ids = (over: Partial<HubView>, list = LIST) =>
	applyHubView(list, view(over), NOW, { gemCents: 30 }).ids;

describe("hub view in the URL", () => {
	test("defaults stay out of the URL, values keep a fixed order", () => {
		expect(viewToQuery(DEFAULT_VIEW)).toBe("");
		expect(isDefaultView(viewFromQuery({}))).toBe(true);
		const v = viewFromQuery({
			kind: "side,job,boss",
			map: "Upward,badwater,upward",
			q: "  burn  ",
			sort: "reward",
		});
		expect(v).toMatchObject({
			kind: ["job", "side"],
			map: ["badwater", "upward"],
			q: "burn",
			sort: "reward",
		});
		expect(viewToQuery(v)).toBe(
			"kind=job%2Cside&map=badwater%2Cupward&q=burn&sort=reward"
		);
		expect(viewFromQuery(new URLSearchParams(viewToQuery(v)))).toEqual(v);
		expect(activeFilterCount(v)).toBe(5);
	});

	test("status any clears it, old show links still work", () => {
		expect(viewFromQuery({ status: "any" }).status).toEqual([]);
		expect(viewToQuery(view({ status: [] }))).toBe("status=any");
		expect(viewFromQuery({ show: "done" }).status).toEqual([
			"claimed",
			"ended",
		]);
		expect(viewFromQuery({ kind: "all", show: "ready" })).toEqual(
			view({ status: ["ready"] })
		);
		expect(hasViewParams({ show: "open" })).toBe(true);
		expect(hasViewParams({ use: "saved" })).toBe(false);
	});
});

describe("the layout of the cards (#990)", () => {
	test("it is kept in the URL and is not a filter", () => {
		const stack = viewFromQuery({ layout: "stack", sort: "az" });
		expect(stack.layout).toBe("stack");
		expect(viewToQuery(stack)).toBe("sort=az&layout=stack");
		expect(viewFromQuery(new URLSearchParams(viewToQuery(stack)))).toEqual(
			stack
		);
		expect(hasViewParams({ layout: "list" })).toBe(true);
		expect(isDefaultView(view({ layout: "list" }))).toBe(true);
		expect(activeFilterCount(view({ layout: "list" }))).toBe(0);
		expect(viewFromQuery({ layout: "carousel" }).layout).toBe("grid");
		expect(ids({ layout: "list" })).toEqual(ids({}));
	});
});

describe("contracts of a campaign (#1627)", () => {
	const episode = card("Ep 3", {
		campaign: { image: null, name: "Ep 3: Machine Attacks", setId: "s3" },
	});
	const list = [...LIST, episode];

	test("the Campaign filter has its own word in the URL", () => {
		const v = viewFromQuery({ from: "campaign,nope" });
		expect(v).toEqual(view({ from: ["campaign"] }));
		expect(viewToQuery(v)).toBe("from=campaign");
		expect(activeFilterCount(v)).toBe(1);
	});

	test("it keeps only them, counts them, and the search finds the word", () => {
		expect(ids({ from: ["campaign"] }, list)).toEqual(["Ep 3"]);
		expect(ids({ from: ["campaign"], kind: ["class"] }, list)).toEqual([]);
		expect(ids({ q: "machine attacks" }, list)).toEqual(["Ep 3"]);
		const { facets } = applyHubView(list, view({}), NOW);
		expect(facets.from).toMatchObject([{ count: 1, value: "campaign" }]);
	});
});

describe("applyHubView", () => {
	test("default: open work in board order, tracked first", () => {
		expect(ids({})).toEqual(["Pyro hunt", "Event pack", "Sweeper", "Rank S"]);
	});

	test("OR inside a facet, AND across facets", () => {
		expect(ids({ kind: ["job", "class"] })).toEqual(["Sweeper", "Rank S"]);
		expect(ids({ kind: ["job", "class"], level: ["4"] })).toEqual(["Rank S"]);
		expect(ids({ cls: ["pyro"] })).toEqual(["Pyro hunt"]);
		expect(ids({ map: ["upward"], mode: ["payload"] })).toEqual(["Pyro hunt"]);
		expect(ids({ track: ["tracked"] })).toEqual(["Pyro hunt"]);
		expect(ids({ time: ["event"] })).toEqual(["Event pack"]);
		expect(ids({ tier: ["s"] })).toEqual(["Rank S"]);
		expect(ids({ reward: ["gems", "plus"] })).toEqual(["Pyro hunt", "Rank S"]);
		expect(ids({ status: ["claimed"] })).toEqual(["Old"]);
	});

	test("text search reads titles, rules and pack groups", () => {
		expect(ids({ q: "burn upward" })).toEqual(["Pyro hunt"]);
		expect(ids({ q: "smissmas" })).toEqual(["Event pack"]);
		expect(ids({ q: "saxton", status: [] })).toHaveLength(LIST.length);
		expect(ids({ q: "nothing like this" })).toEqual([]);
	});

	test("sorts", () => {
		const open = { status: [] as HubView["status"] };
		expect(ids({ ...open, sort: "progress" })[0]).toBe("Event pack");
		expect(ids({ ...open, sort: "progress" })[1]).toBe("Sweeper");
		expect(ids({ ...open, sort: "ending" }).slice(0, 2)).toEqual([
			"Rank S",
			"Sweeper",
		]);
		expect(ids({ ...open, sort: "reward" }).slice(0, 3)).toEqual([
			"Rank S",
			"Sweeper",
			"Pyro hunt",
		]);
		expect(ids({ ...open, sort: "difficulty" }).slice(0, 2)).toEqual([
			"Rank S",
			"Sweeper",
		]);
		expect(ids({ ...open, sort: "newest" })[0]).toBe("Sweeper");
		// A one-task quest sorts by its task: "Burn 25 players on Upward".
		expect(ids({ ...open, sort: "az" })).toEqual([
			"Pyro hunt",
			"Event pack",
			"Old",
			"Rank S",
			"Sweeper",
		]);
		expect(hubTitle(LIST[1] as HubContract)).toBe("Burn 25 players on Upward");
	});

	test("each chip counts with the other filters kept", () => {
		const { facets, total } = applyHubView(LIST, view({ kind: ["job"] }), NOW);
		expect(total).toBe(LIST.length);
		const count = (facet: keyof typeof facets, value: string) =>
			facets[facet].find((f) => f.value === value)?.count;
		expect(count("kind", "job")).toBe(1);
		expect(count("kind", "class")).toBe(1);
		expect(count("kind", "side")).toBe(0);
		expect(count("status", "active")).toBe(1);
		expect(count("status", "new")).toBe(0);
		expect(facets.status.map((f) => f.value)).toEqual([
			"new",
			"active",
			"ready",
			"claimed",
		]);
		expect(facets.map.map((f) => f.value)).toEqual(["upward", "any"]);
	});
});

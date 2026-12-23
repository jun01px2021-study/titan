/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import {
	searchHub,
	setCount,
	setSearchText,
	setsIn,
	startsAt,
	waitsForEvent,
} from "./hub-search";
import type { Hub, HubCategory, HubChallenge, HubSet } from "./types";

const challenge = (name: string, locked = false): HubChallenge => ({
	description: null,
	id: name,
	locked,
	name: locked ? null : name,
	owned: false,
	pinned: false,
	points: 1,
	progress: 0,
	rewards: [],
	status: null,
	unlockAt: "2026-01-01T00:00:00.000Z",
});

const set = (
	id: string,
	name: string,
	buckets: HubSet["buckets"],
	challenges: HubChallenge[] = []
): HubSet => ({
	bonusAvailable: null,
	bonusMine: null,
	buckets,
	categoryId: "c",
	challenges,
	description: "",
	expired: false,
	expiresAt: null,
	hasCode: false,
	host: null,
	id,
	lockedBy: [],
	name,
	plusMonths: 0,
	progressPercent: 0,
	rewards: [],
});

const category = (id: string, name: string, sets: HubSet[]): HubCategory => ({
	banner: "",
	description: "",
	id,
	name,
	sets,
});

const hub = (): Hub => ({
	activeCount: 0,
	activeLimit: 10,
	activeWarning: 8,
	categories: [
		category("halloween", "Halloween", [
			set("pumpkin", "Pumpkin Patch", ["available"], [challenge("Medic Rush")]),
			set("ghost", "Ghost Hunt", ["active"], [challenge("Secret", true)]),
		]),
		category("mvm", "Mann vs Machine", [
			set("tank", "Tank Buster", ["available", "completed"]),
		]),
	],
	now: "2026-01-01T00:00:00.000Z",
});

describe("searchHub", () => {
	test("keeps every set without a query", () => {
		expect(setCount(searchHub(hub(), ""), "leaderboard")).toBe(3);
	});

	test("matches set names, any order and case", () => {
		const shown = searchHub(hub(), "BUSTER tank");
		expect(shown.categories.flatMap((c) => c.sets.map((s) => s.id))).toEqual([
			"tank",
		]);
	});

	test("matches through the category name", () => {
		const shown = searchHub(hub(), "hallo");
		expect(setCount(shown, "leaderboard")).toBe(2);
		expect(setCount(shown, "available")).toBe(1);
		expect(setCount(shown, "active")).toBe(1);
	});

	test("matches unlocked challenge names but not locked ones", () => {
		expect(setCount(searchHub(hub(), "medic"), "leaderboard")).toBe(1);
		expect(setCount(searchHub(hub(), "secret"), "leaderboard")).toBe(0);
	});

	test("matches a step's task, map, mode and reward, not of a hidden step", () => {
		const base = hub();
		const [patch, ghost] = base.categories[0]?.sets ?? [];
		if (!(patch?.challenges[0] && ghost?.challenges[0])) {
			throw new Error("fixture");
		}
		const details = {
			description: "Heal 500 health",
			rewards: [
				{
					description: "",
					image: "",
					itemId: "r",
					label: "Haunted Crate",
					legacyItemId: null,
					name: "Haunted Crate",
					quality: "Unique",
					quantity: 1,
					type: "Crate",
				},
			],
			rules: {
				classes: [],
				maps: [{ match: "exact" as const, pattern: "pl_upward" }],
				modes: ["payload"],
				timeLimit: null,
			},
		};
		Object.assign(patch.challenges[0], details);
		Object.assign(ghost.challenges[0], details);
		for (const words of ["heal", "pl_upward", "payload", "haunted crate"]) {
			const shown = searchHub(base, words);
			expect(shown.categories.flatMap((c) => c.sets.map((s) => s.id))).toEqual([
				"pumpkin",
			]);
		}
	});

	test("counts the sets of one tab", () => {
		const shown = searchHub(hub(), "tank");
		expect(setCount(shown, "completed")).toBe(1);
		expect(setCount(shown, "expired")).toBe(0);
	});

	test("live: not started, running and paused sets in one list", () => {
		const base = hub();
		expect(setCount(base, "live")).toBe(3);
		const ghost = base.categories[0]?.sets[1];
		if (!ghost) {
			throw new Error("fixture");
		}
		ghost.buckets = ["disabled"];
		expect(setCount(base, "live")).toBe(3);
		ghost.expired = true;
		expect(setCount(base, "live")).toBe(2);
	});

	test("live: an event's campaign shows before the player joins", () => {
		const gathering = {
			...set("gathering", "The Gathering", []),
			event: { id: "e", title: "The Gathering" },
		};
		const events = category("events", "Events", [
			gathering,
			// Not theirs and no event: a pack they were never offered.
			set("other", "Other", []),
			// The same event, over.
			{ ...gathering, expired: true, id: "over" },
		]);
		expect(setsIn(events, "live").map((s) => s.id)).toEqual(["gathering"]);
		expect(waitsForEvent(gathering)).toBe(true);
		expect(waitsForEvent({ ...gathering, buckets: ["active"] })).toBe(false);
	});

	test("live: a campaign with a start date shows before it opens (#1684)", () => {
		const dated = (name: string, unlockAt: string | null) => ({
			...challenge(name, true),
			unlockAt,
		});
		const late = "2027-01-01T00:00:00.000Z";
		const early = "2026-12-30T16:00:00.000Z";
		const steps = [dated("a", late), dated("b", early)];
		const soon = set("soon", "New Year", [], steps);
		const winter = category("winter", "Winter", [
			soon,
			// No date for one of them, or nothing in it: nobody knows its start.
			set("secret", "Secret", [], [dated("a", early), dated("b", null)]),
			set("empty", "Empty", []),
			{ ...soon, expired: true, id: "over" },
			{ ...soon, hasCode: true, id: "code" },
		]);
		expect(setsIn(winter, "live").map((s) => s.id)).toEqual(["soon"]);
		expect(startsAt(soon)).toBe(early);
		expect(startsAt({ ...soon, buckets: ["active"] })).toBeNull();
	});

	test("reads the host name", () => {
		const base = hub();
		const first = base.categories[0]?.sets[0];
		if (!(first && base.categories[0])) {
			throw new Error("fixture");
		}
		first.host = {
			avatar: "",
			name: "Gaben",
			nameColor: "",
			steamId: "1",
			userId: "u",
		};
		expect(setSearchText(base.categories[0], first)).toContain("Gaben");
		expect(setCount(searchHub(base, "gaben"), "leaderboard")).toBe(1);
	});
});

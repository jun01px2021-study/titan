// Timed event effects per game server (#381, #391, #392, #338): which events
// switch on what where, and the weekend's item boxes. Addresses are from the
// documentation range 203.0.113.0/24.
//
// Run: bun test src/services/events/event-effects-schedule.test.ts
import { describe, expect, test } from "bun:test";
import {
	EVENT_EFFECT_KINDS,
	SUPPLY_MULTIPLIERS,
} from "@hype/contracts/event-effects";
import {
	EVENT_EFFECTS,
	EVENT_EFFECTS_MAX,
	EventEffectsServerSectionSchema,
} from "@hype/game-contract";

import { SERVER_TEST_DB_URL } from "../../testing/db";
import { raidTagPolicy } from "./raid-tag";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const { effectsForServer, runningEffects, scheduledEffects, weekendItemBoxes } =
	await import("./event-effects-schedule");

const HOUR = 3_600_000;
/** A Tuesday. */
const NOW = new Date("2026-12-22T12:00:00Z");
const at = (ms: number) => new Date(NOW.getTime() + ms);
const unix = (d: Date) => Math.floor(d.getTime() / 1000);

const A = "203.0.113.5:27015";
const B = "203.0.113.9:27015";
const ADDRESSES = [A, B];
const TITAN = { region: "EU", trust: "official" } as const;

const event = (
	serverIp: string,
	tags: string[],
	start = -HOUR,
	end = HOUR
) => ({
	_id: tags.join(),
	endAt: at(end),
	serverIp,
	startAt: at(start),
	tags,
	title: `Event ${tags.join()}`,
});

test("the game knows every effect staff can set, up to the largest", () => {
	expect<readonly string[]>(EVENT_EFFECTS).toEqual([
		...EVENT_EFFECT_KINDS,
		"itemBoxes",
	]);
	const percent = Math.max(...SUPPLY_MULTIPLIERS) * 100;
	const list = [
		{ endsAt: 2, kind: "supply", percent, startsAt: 1, title: "Supplies" },
	];
	expect(EventEffectsServerSectionSchema.safeParse({ list }).success).toBe(
		true
	);
});

describe("which server gets what", () => {
	const effects = scheduledEffects(
		[
			event(A, ["supply-x3", "mge"]),
			event("203.0.113.9", ["All-Crits"], HOUR, 2 * HOUR),
			event("", ["armageddon"], 2 * HOUR, 3 * HOUR),
			event("198.51.100.1:27015", ["boss-fight"]),
			event(A, ["boss-fight"], -3 * HOUR, -HOUR),
			event(A, ["raid"]),
		],
		ADDRESSES,
		NOW
	);
	const kinds = (address: string, trust: "official" | "community") =>
		effectsForServer(effects, { ...TITAN, address, trust }, NOW).map(
			(e) => e.kind
		);

	test("its own events, and those that name no server", () => {
		expect(kinds(A, "official")).toEqual(["supply", "armageddon"]);
		expect(kinds(B, "official")).toEqual(["allCrits", "armageddon"]);
	});

	test("no server means the Titan servers, not the community's", () => {
		expect(kinds(B, "community")).toEqual(["allCrits"]);
	});

	test("an effect has the event's times, name and multiplier", () => {
		expect(effectsForServer(effects, { ...TITAN, address: A }, NOW)[0]).toEqual(
			{
				endsAt: unix(at(HOUR)),
				kind: "supply",
				percent: 300,
				startsAt: unix(at(-HOUR)),
				title: "Event supply-x3,mge",
			}
		);
	});

	test("an all-day event runs 24 h, a long name and a long list fit", () => {
		const many = Array.from({ length: 20 }, () => ({
			...event(A, ["supply-x2"], -HOUR, -HOUR),
			title: "x".repeat(120),
		}));
		const list = effectsForServer(
			scheduledEffects(many, ADDRESSES, NOW),
			{ ...TITAN, address: A },
			NOW
		);
		expect(list).toHaveLength(EVENT_EFFECTS_MAX);
		expect(list[0]?.endsAt).toBe(unix(at(23 * HOUR)));
		expect(EventEffectsServerSectionSchema.safeParse({ list }).success).toBe(
			true
		);
	});
});

test("an effect runs from its start to just before its end", () => {
	const effects = scheduledEffects(
		[
			{ ...event("", ["armageddon"]), _id: "everywhere" },
			{ ...event(A, ["armageddon", "all-crits"]), _id: "one" },
		],
		ADDRESSES,
		NOW
	);
	const running = (
		address: string,
		when: Date,
		trust: "official" | "community" = "official"
	) =>
		runningEffects(effects, "armageddon", { address, trust }, when).map(
			(e) => e.eventId
		);
	expect(running(A, NOW)).toEqual(["everywhere", "one"]);
	expect(running(B, NOW)).toEqual(["everywhere"]);
	expect(running(B, NOW, "community")).toEqual([]);
	expect(running(A, at(-HOUR))).toHaveLength(2);
	expect(running(A, at(-HOUR - 1000))).toEqual([]);
	expect(running(A, at(HOUR))).toEqual([]);
});

describe("the weekend's item boxes", () => {
	// Hong Kong is UTC+8 all year: Saturday 26 December starts at 16:00 UTC.
	const SATURDAY = unix(new Date("2026-12-25T16:00:00Z"));
	const MONDAY = unix(new Date("2026-12-27T16:00:00Z"));

	test("Saturday and Sunday in the server's own time", () => {
		for (const now of ["2026-12-25T16:00:00Z", "2026-12-27T15:59:59Z"]) {
			expect(weekendItemBoxes(new Date(now), "HK")).toMatchObject({
				endsAt: MONDAY,
				percent: 150,
				startsAt: SATURDAY,
			});
		}
	});

	test("told a day ahead, nothing on other days", () => {
		expect(
			weekendItemBoxes(new Date("2026-12-24T17:00:00Z"), "HK")
		).toMatchObject({ startsAt: SATURDAY });
		expect(weekendItemBoxes(NOW, "HK")).toBeNull();
	});

	test("comes with a server's events", () => {
		const now = new Date("2026-12-26T12:00:00Z");
		expect(
			effectsForServer([], { ...TITAN, address: A }, now).map((e) => e.kind)
		).toEqual(["itemBoxes"]);
	});

	test("stays in a long list, sorted in with the events", () => {
		const now = new Date("2026-12-26T12:00:00Z");
		const day = Math.round((now.getTime() - NOW.getTime()) / HOUR);
		const many = Array.from({ length: 20 }, (_, i) =>
			event(A, ["supply-x2"], (day + i + 1) * HOUR, (day + i + 2) * HOUR)
		);
		const list = effectsForServer(
			scheduledEffects(many, ADDRESSES, now),
			{ ...TITAN, address: A },
			now
		);
		expect(list).toHaveLength(EVENT_EFFECTS_MAX);
		expect(list[0]?.kind).toBe("itemBoxes");
		const starts = list.map((e) => e.startsAt);
		expect(starts).toEqual([...starts].sort((a, b) => a - b));
	});
});

test("only staff set or clear an effect", () => {
	expect(raidTagPolicy(["mge", "All-Crits"], false)).toEqual(["mge"]);
	expect(raidTagPolicy(["mge"], false, ["armageddon", "ctf"])).toEqual([
		"mge",
		"armageddon",
	]);
	expect(raidTagPolicy(["supply-x5"], true)).toEqual(["supply-x5"]);
	expect(raidTagPolicy([], true, ["supply-x5"])).toEqual([]);
});

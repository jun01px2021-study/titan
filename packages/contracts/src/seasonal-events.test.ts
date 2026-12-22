import { describe, expect, test } from "bun:test";

import {
	groupSeasonalEvents,
	type SeasonalEventInput,
	seasonalEventInputSchema,
	seasonalEventStatus,
} from "./seasonal-events";

const input: SeasonalEventInput = {
	banner: "/landing/celebrations.webp",
	endsAt: "2027-01-10T00:00:00.000Z",
	kind: "smissmas",
	links: [{ href: "/advent", label: "Advent calendar" }],
	published: true,
	rewards: ["A gift"],
	startsAt: "2026-12-01T00:00:00.000Z",
	summary: "Snow on every server.",
	title: "Smissmas",
};

const ok = (patch: Partial<SeasonalEventInput>) =>
	seasonalEventInputSchema.safeParse({ ...input, ...patch }).success;

describe("seasonalEventStatus", () => {
	const event = {
		endsAt: new Date("2027-01-10T00:00:00Z"),
		startsAt: new Date("2026-12-01T00:00:00Z"),
	};

	test("runs from the first moment up to, not including, the end", () => {
		const at = (iso: string) => seasonalEventStatus(event, new Date(iso));
		expect(at("2026-11-30T23:59:59.999Z")).toBe("upcoming");
		expect(at("2026-12-01T00:00:00Z")).toBe("current");
		expect(at("2027-01-09T23:59:59.999Z")).toBe("current");
		expect(at("2027-01-10T00:00:00Z")).toBe("past");
	});
});

describe("groupSeasonalEvents", () => {
	test("ends first, starts first, ended last", () => {
		const make = (
			id: string,
			status: "current" | "past" | "upcoming",
			startsAt: string,
			endsAt: string
		) => ({ endsAt, id, startsAt, status });
		const groups = groupSeasonalEvents([
			make("later", "upcoming", "2027-10-01", "2027-11-01"),
			make("old", "past", "2022-08-10", "2022-12-01"),
			make("long", "current", "2026-12-01", "2027-03-01"),
			make("next", "upcoming", "2027-02-06", "2027-02-21"),
			make("recent", "past", "2026-12-20", "2026-12-21"),
			make("short", "current", "2026-12-01", "2027-01-01"),
		]);
		const ids = (items: { id: string }[]) => items.map((e) => e.id);
		expect(ids(groups.current)).toEqual(["short", "long"]);
		expect(ids(groups.upcoming)).toEqual(["next", "later"]);
		expect(ids(groups.past)).toEqual(["recent", "old"]);
	});
});

describe("seasonalEventInputSchema", () => {
	test("takes a whole event and turns its dates into dates", () => {
		const parsed = seasonalEventInputSchema.parse(input);
		expect(parsed.startsAt).toEqual(new Date("2026-12-01T00:00:00Z"));
	});

	test("refuses an end that is not after the start", () => {
		expect(ok({ endsAt: input.startsAt })).toBe(false);
	});

	test("links and pictures are ours or https", () => {
		expect(ok({ banner: "" })).toBe(true);
		expect(ok({ banner: "https://example.com/a.png" })).toBe(true);
		expect(ok({ banner: "http://example.com/a.png" })).toBe(false);
		for (const href of ["javascript:alert(1)", "//evil.example", "advent"]) {
			expect(ok({ links: [{ href, label: "Bad" }] })).toBe(false);
		}
	});
});

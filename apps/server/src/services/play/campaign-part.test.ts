// The limited campaign of the live feed (#1684): when it shows.
import { expect, test } from "bun:test";

import { campaignPart } from "./campaign-part";

const NOW = new Date("2026-12-27T12:00:00.000Z");
const newYear = {
	expiresAt: new Date("2027-01-02T16:00:00.000Z"),
	image: "/landing/scenes/winter-trio.webp",
	name: "New Year 2027",
	unlockAt: new Date("2026-12-30T16:00:00.000Z"),
};
const smissmas = {
	expiresAt: new Date("2027-01-07T00:00:00.000Z"),
	image: "",
	name: "Smissmas",
	unlockAt: new Date("2026-12-15T00:00:00.000Z"),
};

test("a campaign to come goes before one that runs", () => {
	expect(campaignPart([smissmas, newYear], NOW)).toEqual({
		endsAt: "2027-01-02T16:00:00.000Z",
		image: "/landing/scenes/winter-trio.webp",
		name: "New Year 2027",
		startsAt: "2026-12-30T16:00:00.000Z",
	});
});

test("more than a week ahead, or over: not shown", () => {
	const early = new Date("2026-12-23T15:59:00.000Z");
	expect(campaignPart([newYear], early)).toBeNull();
	expect(campaignPart([smissmas, newYear], early)?.name).toBe("Smissmas");
	expect(campaignPart([newYear], newYear.expiresAt)).toBeNull();
});

test("no picture is null, a pack without an end or a start is none", () => {
	expect(campaignPart([smissmas], NOW)?.image).toBeNull();
	expect(campaignPart([{ ...newYear, expiresAt: null }], NOW)).toBeNull();
	expect(campaignPart([{ ...newYear, unlockAt: null }], NOW)).toBeNull();
	expect(campaignPart([], NOW)).toBeNull();
});

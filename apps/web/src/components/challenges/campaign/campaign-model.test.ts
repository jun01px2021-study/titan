/// <reference types="bun" />

import { describe, expect, test } from "bun:test";

import type { HubCategory, HubChallenge, HubSet } from "../types";
import {
	campaignOf,
	inShow,
	isWaiting,
	laneOf,
	pickCampaign,
	priceWords,
	segmentsOf,
	showOf,
	startWords,
	stepSentence,
	unlockPrice,
	waitWords,
} from "./campaign-model";

const challenge = (name: string, progress = 0): HubChallenge => ({
	description: null,
	id: name,
	locked: false,
	name,
	owned: progress > 0,
	pinned: false,
	points: 10,
	progress,
	rewards: [],
	status: null,
	unlockAt: null,
});

test("a step whose text is only a place or a part says what to do", () => {
	expect(stepSentence("Win a round", "on Act I")).toBe("Win a round on Act I");
	expect(stepSentence("Eliminate Players (IX)", "Stage 9")).toBe(
		"Eliminate Players (IX), stage 9"
	);
	expect(stepSentence("Survive", "Wave 16 - 30")).toBe("Survive, wave 16 - 30");
	expect(stepSentence("Giants", "Kill 4 giants.")).toBe("Kill 4 giants.");
	expect(stepSentence("Reach Merasmus", "")).toBe("Reach Merasmus");
});

const set = (id: string, patch: Partial<HubSet> = {}): HubSet => ({
	bonusAvailable: null,
	bonusMine: null,
	buckets: ["active"],
	categoryId: "c",
	challenges: [],
	description: "",
	expired: false,
	expiresAt: null,
	hasCode: false,
	host: null,
	id,
	lockedBy: [],
	name: id,
	plusMonths: 0,
	progressPercent: 0,
	rewards: [],
	...patch,
});

const category = (sets: HubSet[]): HubCategory => ({
	banner: "",
	description: "",
	id: "c",
	name: "Events",
	sets,
});

/** The campaign of an event, before the player joined the event's server. */
const eventSet = (patch: Partial<HubSet> = {}) =>
	set("gathering", {
		buckets: [],
		challenges: [challenge("Win 10 rounds"), challenge("Kills as Soldier")],
		event: { id: "e", title: "The Gathering" },
		...patch,
	});

const statesOf = (s: HubSet) =>
	campaignOf(category([s]), s, "live").steps.map((step) => step.state);

describe("the campaign of an event", () => {
	test("is locked until the player joins the event's server", () => {
		const waiting = eventSet();
		expect(isWaiting(waiting)).toBe(true);
		expect(waitWords(waiting)).toBe("Join the event server to unlock");
		expect(campaignOf(category([waiting]), waiting, "live").locked).toBe(true);
		expect(statesOf(waiting)).toEqual(["locked", "locked"]);
	});

	test("opens every contract at once, in the order the host chose", () => {
		const joined = eventSet({ buckets: ["active"] });
		const campaign = campaignOf(category([joined]), joined, "live");
		expect(campaign.locked).toBe(false);
		expect(campaign.ordered).toBe(false);
		expect(campaign.steps.map((s) => s.challenge.name)).toEqual([
			"Win 10 rounds",
			"Kills as Soldier",
		]);
		expect(statesOf(joined)).not.toContain("locked");
		expect(waitWords(joined)).toBe("");
	});

	test("counts its finished contracts from the left", () => {
		const joined = eventSet({
			buckets: ["active"],
			challenges: [challenge("Win 10 rounds"), challenge("Kills", 10)],
		});
		const campaign = campaignOf(category([joined]), joined, "live");
		expect(segmentsOf(campaign).map((s) => s.done)).toEqual([true, false]);
	});

	test("does not open before a campaign the player can play", () => {
		const open = set("open", { challenges: [challenge("Kills")] });
		const all = category([eventSet(), open]);
		const groups = [{ category: all, sets: all.sets }];
		expect(pickCampaign(groups, null, "live")?.set.id).toBe("open");
		expect(pickCampaign(groups, "gathering", "live")?.set.id).toBe("gathering");
	});
});

describe("a campaign with a start date (#1684)", () => {
	const START = "2026-12-30T16:00:00.000Z";
	const locked = (name: string): HubChallenge => ({
		...challenge(name),
		locked: true,
		unlockAt: START,
	});
	const soon = set("new-year", {
		buckets: [],
		challenges: [locked("Party Guest"), locked("Fresh Start")],
		expiresAt: "2027-01-02T16:00:00.000Z",
	});

	test("shows locked, in any order, and nothing to do for it", () => {
		const campaign = campaignOf(category([soon]), soon, "live");
		expect(campaign.locked).toBe(true);
		expect(campaign.ordered).toBe(false);
		expect(statesOf(soon)).toEqual(["locked", "locked"]);
		expect(waitWords(soon)).toBe("");
	});

	test("counts down to its start", () => {
		const at = (iso: string) => startWords(START, Date.parse(iso));
		expect(at("2026-12-24T12:00:00.000Z")).toBe("Starts in 6 d");
		expect(at("2026-12-30T11:00:00.000Z")).toBe("Starts in 5 h");
		expect(at(START)).toBe("Starts now");
	});

	test("does not open before a campaign the player can play", () => {
		const open = set("open", { challenges: [challenge("Kills")] });
		const all = category([soon, open]);
		const groups = [{ category: all, sets: all.sets }];
		expect(pickCampaign(groups, null, "live")?.set.id).toBe("open");
	});
});

test("a campaign that waits for another one names it", () => {
	const later = set("later", { buckets: ["available"], lockedBy: ["Act I"] });
	expect(isWaiting(later)).toBe(true);
	expect(waitWords(later)).toBe("Opens when you finish Act I");
});

test("the quick filter of an address: Live unless it names another", () => {
	expect(showOf(null)).toBe("live");
	expect(showOf("nonsense")).toBe("live");
	expect(showOf("completed")).toBe("completed");
	expect(showOf("all")).toBe("all");
});

test("no quick filter: every campaign, each drawn as its own kind", () => {
	const ended = set("ended", { buckets: ["expired"], expired: true });
	const live = set("live");
	const notTheirs = set("other", { buckets: [] });
	expect(inShow(ended, "live")).toBe(false);
	expect(inShow(ended, "all")).toBe(true);
	expect(inShow(notTheirs, "all")).toBe(false);
	expect(laneOf(ended, "all")).toBe("expired");
	expect(laneOf(live, "all")).toBe("live");
	expect(laneOf(live, "completed")).toBe("completed");
});

describe("a campaign to unlock with gems (#190, #751)", () => {
	const NOW = Date.parse("2026-12-24T12:00:00.000Z");
	const priced = set("week-12", {
		buckets: ["available"],
		challenges: [challenge("House Call"), challenge("Self Care")],
		freeAt: "2026-12-31T00:00:00.000Z",
		gemPrice: 500,
	});

	test("is locked and asks for its price", () => {
		expect(isWaiting(priced)).toBe(true);
		expect(unlockPrice(priced)).toBe(500);
		expect(waitWords(priced)).toBe("");
		expect(statesOf(priced)).toEqual(["locked", "locked"]);
		expect(priceWords(priced, 500, NOW)).toBe("500 gems, free in 6 d");
	});

	test("one that never gets free says the price only", () => {
		const act = set("act-1", { freeAt: null, gemPrice: 2000 });
		expect(priceWords(act, 2000, NOW)).toBe("2,000 gems");
	});

	test("the campaigns to finish first come before the price", () => {
		const act = set("act-2", { gemPrice: 2000, lockedBy: ["Act I"] });
		expect(unlockPrice(act)).toBeNull();
		expect(waitWords(act)).toBe("Opens when you finish Act I");
	});

	test("with no price it is open", () => {
		const mine = set("mine", { challenges: [challenge("House Call")] });
		expect(unlockPrice(mine)).toBeNull();
		expect(isWaiting(mine)).toBe(false);
	});
});

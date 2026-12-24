/// <reference types="bun" />
// The sponsored quest form: what it says is wrong, and the request it sends.
import { describe, expect, test } from "bun:test";
import {
	type SponsoredQuestTargetOption,
	sponsoredQuestCreateSchema,
} from "@hype/contracts/sponsored-quests";

import { newTask } from "@/components/player-contracts/designer/draft";

import {
	draftBody,
	draftProblem,
	newSponsorDraft,
	poolOf,
	type SponsorDraft,
} from "./quest-draft";

const SERVER = "a".repeat(24);
const server: SponsoredQuestTargetOption = {
	href: `/servers/${SERVER}`,
	id: SERVER,
	kind: "server",
	name: "My server",
};
const creator: SponsoredQuestTargetOption = {
	href: "/u/1",
	id: "",
	kind: "creator",
	name: "Me",
};

const draft = (over: Partial<SponsorDraft> = {}): SponsorDraft => ({
	...newSponsorDraft([server, creator], newTask("kill")),
	...over,
});

const RICH = 100_000_000;

describe("the pool", () => {
	test("is the reward of every player, null while a number is missing", () => {
		expect(poolOf(draft({ reward: "5", slots: "10" }))).toBe(5000);
		expect(poolOf(draft({ reward: "" }))).toBeNull();
	});
});

describe("what is wrong", () => {
	test("nothing with a new one and enough credits", () => {
		expect(draftProblem(draft(), 5000)).toBeNull();
		expect(draftProblem(draft(), 4999)).toContain("enough credits");
	});

	test("numbers outside the limits", () => {
		expect(draftProblem(draft({ reward: "0" }), RICH)).toContain("$1 to");
		expect(draftProblem(draft({ slots: "101" }), RICH)).toContain("1 to 100");
		expect(draftProblem(draft({ days: "15" }), RICH)).toContain("14 days");
		expect(
			draftProblem(draft({ reward: "1000", slots: "11" }), RICH)
		).toContain("$10,000");
		const task = { ...newTask("kill"), goal: "" };
		expect(draftProblem(draft({ task }), RICH)).toContain("goal");
	});
});

describe("the request", () => {
	test("is one the server takes, for a server and for a creator", () => {
		const body = draftBody(draft({ description: "  Get some kills " }));
		expect(sponsoredQuestCreateSchema.safeParse(body).success).toBe(true);
		expect(body).toMatchObject({
			description: "Get some kills",
			durationDays: 7,
			rewardCents: 500,
			slots: 10,
			target: { kind: "server", serverId: SERVER },
		});
		expect(draftBody(draft({ target: "creator" })).target).toEqual({
			kind: "creator",
		});
	});
});

// Run: bun test src/agent-tags.test.ts
import { expect, test } from "bun:test";

import {
	AGENT_TAGS_TAG,
	AGENT_TAGS_TOTAL,
	agentName,
	agentTagsLine,
	isAgentTagsTag,
	withAgentTags,
} from "./agent-tags";
import { eventEffectOf } from "./event-effects";
import { sourceLine } from "./item-source";

test("the tag counts in any case, and is no timed effect", () => {
	expect(isAgentTagsTag(" Agent-Tags ")).toBe(true);
	expect(isAgentTagsTag("agent")).toBe(false);
	expect(eventEffectOf(AGENT_TAGS_TAG)).toBeNull();
});

test("switching it keeps every other tag", () => {
	expect(withAgentTags(["mge", "Agent-Tags"], true)).toEqual([
		"mge",
		AGENT_TAGS_TAG,
	]);
	expect(withAgentTags(["mge", "Agent-Tags"], false)).toEqual(["mge"]);
});

test("numbers have three digits", () => {
	expect([1, 42, 100].map(agentName)).toEqual([
		"Agent 001",
		"Agent 042",
		"Agent 100",
	]);
});

test("the event's page says how many are left", () => {
	const total = AGENT_TAGS_TOTAL;
	expect(agentTagsLine({ left: 38, total })).toBe(
		"A numbered name tag for the first 100 players, 38 of 100 left"
	);
	expect(agentTagsLine({ left: 0, total })).toBe(
		"A numbered name tag for the first 100 players, all given out"
	);
});

test("the item says how it was earned, with the same number of players", () => {
	expect(sourceLine({ kind: "agent-tag", name: "Boss Night" })).toBe(
		`Joined Boss Night as one of the first ${AGENT_TAGS_TOTAL} players`
	);
});

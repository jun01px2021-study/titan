// The day's update written by an AI (#1999): what is asked, and what an answer
// has to pass before players read it.
//   cd apps/server && bun test src/services/updates/releases/ai.test.ts
import { describe, expect, test } from "bun:test";

import { writeWithAi } from "./ai";
import type { AiAsk } from "./opencode";
import { sourceLines } from "./plain";

const DAY = "2026-12-24";
const RELEASES = [
	{
		body: "- Low performance mode turns off effects",
		tag: "desktop-v0.2.36",
	},
	{
		body: [
			"- feat(pets): your pet follows you around (Refs #1) (b1550e9c5)",
			"- feat(pets): 12 new hats for your pet (b1550e9c5)",
			"- fix(mvm): the wave number is right again (b1550e9c5)",
			"- feat(casino): roulette has a table for 8 players (b1550e9c5)",
			"- fix(shop): an exploit that gave free gems is closed (b1550e9c5)",
			"- test(web): the contest page waits for the winner (b1550e9c5)",
			"- refactor(pets): one list of pets (b1550e9c5)",
			"- feat(admin): one page for every report (b1550e9c5)",
		].join("\n"),
		tag: "plugins-v3.2.2.970",
	},
];
const LINES = sourceLines(RELEASES);

const PETS = { from: [2, 3], text: "Pets follow you around, with 12 new hats" };
const WAVES = { from: [4], text: "The wave number is right again." };
const ROULETTE = { from: [5], text: "Roulette has a table for 8 players." };
const GOOD = {
	groups: [
		{ lines: [PETS], name: "Pets" },
		{ lines: [WAVES], name: "MvM" },
		{ lines: [ROULETTE], name: "Arcade" },
	],
	summary: "Your pet follows you around \u2014 and roulette has a table.",
	title: "Pets that follow you around",
};
const FINE = { wrong: [] };

/** An AI that gives these answers in turn, and the questions it got. */
function answers(...replies: unknown[]) {
	const asked: AiAsk[] = [];
	const ask = (question: AiAsk) => {
		asked.push(question);
		const reply = replies[asked.length - 1];
		return reply instanceof Error
			? Promise.reject(reply)
			: Promise.resolve(
					typeof reply === "string" ? reply : JSON.stringify(reply)
				);
	};
	return { ask, asked };
}
const withLine = (line: { from: number[]; text: string }) => ({
	...GOOD,
	groups: [...GOOD.groups, { lines: [line], name: "Shop" }],
});

describe("what the AI reads", () => {
	test("is what players may know: no hole, no staff page, no work inside", () => {
		expect(LINES.map((line) => line.text)).toEqual([
			"Low performance mode turns off effects",
			"feat(pets): your pet follows you around",
			"feat(pets): 12 new hats for your pet",
			"fix(mvm): the wave number is right again",
			"feat(casino): roulette has a table for 8 players",
		]);
	});

	test("comes in numbered lines, with the launcher's own named", async () => {
		const { ask, asked } = answers(GOOD, FINE);
		await writeWithAi(DAY, LINES, ask, { title: "Pets are on" });
		expect(asked).toHaveLength(2);
		expect(asked[0]?.session).toBe(`titan-updates:${DAY}`);
		expect(asked[0]?.user).toContain("1. Launcher: Low performance mode");
		expect(asked[0]?.user).toContain('The title is now "Pets are on"');
		expect(asked[1]?.user).toContain("note: feat(pets): 12 new hats");
	});
});

describe("what it writes", () => {
	test("has a place for a weapon that got stronger or weaker", async () => {
		const lines = sourceLines([
			{
				body: [
					"- fix(x1000): the Force-A-Nature throws a hit player less far (1693d008a)",
					"- fix(x1000): the Shortstop's extra health no longer stays on a player who changes to another weapon (a52ca7810)",
				].join("\n"),
				tag: "plugins-v3.2.3.1094",
			},
		]);
		expect(lines).toHaveLength(2);
		const text = "On x1000, the Force-A-Nature throws a hit player less far.";
		const { ask, asked } = answers(
			{
				groups: [{ lines: [{ from: [1], text }], name: "Weapons" }],
				summary: "The Force-A-Nature throws players less far on x1000.",
				title: "A calmer Force-A-Nature on x1000",
			},
			FINE
		);
		expect(await writeWithAi(DAY, lines, ask)).toMatchObject({
			body: `## Weapons\n\n- ${text}`,
		});
		expect(asked[0]?.system).toContain('always have the group "Weapons"');
	});

	test("becomes a title, a summary and a text in groups", async () => {
		const { ask } = answers(
			`\`\`\`json\n${JSON.stringify(GOOD)}\n\`\`\``,
			FINE
		);
		expect(await writeWithAi(DAY, LINES, ask)).toEqual({
			body: [
				"## Pets",
				"- Pets follow you around, with 12 new hats.",
				"## MvM",
				"- The wave number is right again.",
				"## Arcade",
				"- Roulette has a table for 8 players.",
			].join("\n\n"),
			summary: "Your pet follows you around, and roulette has a table.",
			title: GOOD.title,
		});
	});

	test.each([
		["a hole", { from: [2], text: "An exploit with free gems is closed." }],
		["a staff word", { from: [2], text: "Moderators see your pet too." }],
		["a made-up number", { from: [3], text: "Your pet has 15 new hats." }],
		["no source", { from: [99], text: "Your pet can swim in every river." }],
	])("loses a sentence with %s", async (_, line) => {
		const { ask } = answers(withLine(line), FINE);
		const text = await writeWithAi(DAY, LINES, ask);
		expect(text).toMatchObject({ title: GOOD.title });
		expect(JSON.stringify(text)).not.toContain(line.text);
	});

	test("loses a sentence the second look finds wrong", async () => {
		const { ask } = answers(GOOD, { wrong: [{ id: 3, why: "not 8" }] });
		const text = await writeWithAi(DAY, LINES, ask);
		expect(text).toMatchObject({ title: GOOD.title });
		expect(JSON.stringify(text)).not.toContain("Roulette has");
	});

	test.each<[string, unknown]>([
		["names no change", { ...GOOD, title: "Update of 24 December" }],
		["not for players", { ...GOOD, title: "An exploit is closed" }],
		["not in the notes", { ...GOOD, title: "99 new pets for you" }],
		["not the JSON object", "Here is your update!"],
	])("is asked for again when it is refused: %s", async (reason, bad) => {
		const { ask, asked } = answers(bad, GOOD, FINE);
		expect(await writeWithAi(DAY, LINES, ask)).toMatchObject({
			title: GOOD.title,
		});
		expect(asked[1]?.user).toContain(reason);
	});

	test("is not used when it stays bad or does not come", async () => {
		const bad = answers("no", "no", "no", GOOD);
		expect(await writeWithAi(DAY, LINES, bad.ask)).toContain("not the JSON");
		expect(bad.asked).toHaveLength(3);
		const wrong = { wrong: [{ id: "title", why: "no pets" }] };
		const doubted = answers(GOOD, wrong, GOOD, wrong, GOOD, wrong);
		expect(await writeWithAi(DAY, LINES, doubted.ask)).toContain("no pets");
		const down = answers(new Error("the AI answered 503"));
		expect(await writeWithAi(DAY, LINES, down.ask)).toBe("the AI answered 503");
		expect(down.asked).toHaveLength(1);
	});
});

// The Win runs docs page (#213) quotes the limits, every reward and the rules:
// each is compared with what the server uses (docs/CONVENTIONS.md "Runtime
// testing"). Pure: no database.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
	WIN_RUN,
	WIN_RUN_LADDER,
	WIN_RUN_RULES,
	WIN_RUN_TOP,
} from "@hype/contracts/win-run";
import { prizeText } from "@hype/contracts/win-run-text";

const page = readFileSync(
	join(import.meta.dir, "../../fumadocs/content/docs/progression/win-runs.mdx"),
	"utf8"
).replaceAll("\r\n", "\n");

describe("the Win runs docs quote the rules", () => {
	test("how a run ends, and how many there are", () => {
		expect(page).toContain(
			`A run ends after **${WIN_RUN.lossLimit} losses**, after **${WIN_RUN_TOP} wins**`
		);
		expect(page).toContain(`**${WIN_RUN.runsPerWeek} runs a week**`);
	});

	test("every reward, and no other", () => {
		const rows = WIN_RUN_LADDER.map(
			(prize, index) => `| ${index + 1} | ${prizeText(prize)} |`
		);
		expect(page).toContain(
			`| Wins | Reward |\n| --- | --- |\n${rows.join("\n")}\n\n`
		);
	});

	test("which games count, word for word", () => {
		expect(page).toContain(
			`${WIN_RUN_RULES.map((rule) => `- ${rule}`).join("\n")}\n\n`
		);
	});
});

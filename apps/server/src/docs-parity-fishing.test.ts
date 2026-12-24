// The Old Pond docs page quotes the game's rules: every number on it is
// compared with the rules the server enforces (docs/CONVENTIONS.md "Runtime
// testing"). Pure: no database.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { ARCADE_PLAY_RULES } from "@hype/contracts/arcade-play";
import { FARM_RULES } from "@hype/contracts/farm-catalog";
import { FISHING_CATCHES, fishingCatch } from "@hype/contracts/fishing-catches";
import { FISHING_RULES, formatGrams } from "@hype/contracts/fishing-rules";

const doc = (name: string) =>
	readFileSync(
		join(import.meta.dir, "../../fumadocs/content/docs", name),
		"utf8"
	).replace(/\s+/g, " ");
const page = doc("casino/the-old-pond.mdx");
const seconds = (ms: number) => ms / 1000;
const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;
const clock = (hour: number) => `${String(hour % 24).padStart(2, "0")}:00`;

describe("the Old Pond docs quote the game's rules", () => {
	test("the times", () => {
		const { biteMaxMs, biteMinMs, strikeCalmMs, strikeMs } = FISHING_RULES;
		expect(page).toContain(
			`after **${seconds(biteMinMs)} to ${seconds(biteMaxMs)} seconds**`
		);
		expect(page).toContain(`You have **${seconds(strikeMs)} seconds**`);
		expect(page).toContain(`**${seconds(strikeCalmMs)} seconds** to strike`);
	});

	test("everything in the pond, with weight, price and hours", () => {
		expect(page).toContain(`There are **${FISHING_CATCHES.length}** things`);
		for (const { id } of FISHING_CATCHES) {
			const { cents, grams, hours, name, rarity } = fishingCatch(id);
			const bites = hours
				? `${clock(hours[0])} to ${clock(hours[1])} UTC`
				: "All day";
			const kind = `${rarity.charAt(0).toUpperCase()}${rarity.slice(1)}`;
			expect(page).toContain(
				`| ${name} | ${kind} | ${formatGrams(grams[0])} to ${formatGrams(grams[1])} | ${dollars(cents[0])} to ${dollars(cents[1])} | ${bites} |`
			);
		}
	});

	test("the basket, the XP and the weekly limit", () => {
		const { actions } = ARCADE_PLAY_RULES.fishing;
		expect(page).toContain(`basket holds **${FISHING_RULES.basket}** catches`);
		expect(page).toContain(`pays **${actions.first} XP**`);
		expect(page).toContain(`and **${actions.sell} XP**`);
		const cap = `**$${FARM_RULES.weeklyCapCents / 100}**`;
		expect(page).toContain(`at most ${cap} in credits a week`);
		expect(doc("casino/titan-farm.mdx")).toContain(`from the same ${cap}`);
	});

	test("no em dashes on the page", () => {
		expect(page).not.toContain("—");
	});
});

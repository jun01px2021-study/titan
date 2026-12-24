// The Australium Mine docs page quotes the game's rules: every number on it is
// compared with the rules the server enforces (docs/CONVENTIONS.md "Runtime
// testing"). Pure: no database.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { ARCADE_PLAY_RULES } from "@hype/contracts/arcade-play";
import { FARM_RULES } from "@hype/contracts/farm-catalog";
import {
	MINE_HELPER_IDS,
	MINE_HELPERS,
	MINE_RULES,
	mineHitOre,
} from "@hype/contracts/mine-rules";

const doc = (name: string) =>
	readFileSync(
		join(import.meta.dir, "../../fumadocs/content/docs", name),
		"utf8"
	).replace(/\s+/g, " ");
const page = doc("casino/australium-mine.mdx");
const count = (n: number) => n.toLocaleString("en-US");

describe("the Australium Mine docs quote the game's rules", () => {
	test("hits", () => {
		expect(page).toContain(`dig **${mineHitOre(0)} ore** each`);
		expect(page).toContain(`**${MINE_RULES.hitsPerSecond} hits a second**`);
		expect(mineHitOre(1)).toBe(2);
		expect(mineHitOre(10)).toBe(22);
	});

	test("every helper with its price and what it digs", () => {
		expect(page).toContain(`up to level **${MINE_RULES.levels}**`);
		expect(MINE_HELPER_IDS).toHaveLength(6);
		for (const { growth, id, name, perSecond, price } of MINE_HELPERS) {
			const does =
				id === "pickaxe"
					? "Your hits dig 1 ore more, and twice as much every 10 levels"
					: `Digs ${count(perSecond)} ore a second`;
			expect(page).toContain(
				`| ${name} | ${does} | ${count(price)} ore | ${growth}% |`
			);
		}
		expect(page).toContain(`up to **${MINE_RULES.idleHours} hours**`);
	});

	test("smelting and the limits", () => {
		const { actions } = ARCADE_PLAY_RULES.mine;
		expect(page).toContain(
			`pays **$${(MINE_RULES.barCents / 100).toFixed(2)}** and **${actions.smelt} XP**`
		);
		expect(page).toContain(`takes **${count(MINE_RULES.barOre)} ore**`);
		expect(page).toContain(`takes **${MINE_RULES.barGrowth}%** more`);
		expect(page).toContain(`up to **${MINE_RULES.barsPerDay} bars** a day`);
		const cap = `**$${FARM_RULES.weeklyCapCents / 100}**`;
		expect(page).toContain(`at most ${cap} in credits a week`);
		expect(doc("casino/titan-farm.mdx")).toContain(`from the same ${cap}`);
	});

	test("new veins", () => {
		expect(page).toContain(`digs **${MINE_RULES.veinPercent}%** faster`);
		expect(page).toContain(`**${MINE_RULES.veins} times**`);
	});

	test("no em dashes on the page", () => {
		expect(page).not.toContain("—");
	});
});

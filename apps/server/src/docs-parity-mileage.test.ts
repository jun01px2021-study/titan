// The Mileage docs page (#326) quotes what a day and an anniversary pay and
// what each look costs: every number is compared with the constant the server
// uses (docs/CONVENTIONS.md "Runtime testing"). Pure: no database.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { plainText } from "@hype/contracts/colour-codes";
import { FLAIR_KIND_LABEL, findFlairItem } from "@hype/contracts/flair-catalog";
import {
	anniversaryPoints,
	MILEAGE,
	MILEAGE_REWARDS,
} from "@hype/contracts/mileage";

const page = readFileSync(
	join(import.meta.dir, "../../fumadocs/content/docs/economy/mileage.mdx"),
	"utf8"
).replaceAll("\r\n", "\n");

const full = (n: number) => n.toLocaleString("en-US");

describe("the Mileage docs quote the rules", () => {
	test("a day", () => {
		expect(page).toContain(
			`Play **${MILEAGE.dayMinutes} minutes** in a day (UTC) | **${MILEAGE.dayPoints}**`
		);
	});

	test("an anniversary", () => {
		expect(page).toContain(
			`**${MILEAGE.anniversaryPerYear}** for each year, up to **${full(anniversaryPoints(MILEAGE.anniversaryYearsMax))}** from ${MILEAGE.anniversaryYearsMax} years on`
		);
		expect(page).toContain(
			`the **${MILEAGE.anniversaryWindowDays} days** that start on your anniversary`
		);
	});

	test("the first day that counts", () => {
		const day = new Date(MILEAGE.startDay).toLocaleDateString("en-US", {
			day: "numeric",
			month: "long",
			timeZone: "UTC",
			year: "numeric",
		});
		expect(page).toContain(`Days count from **${day}** on`);
	});

	test("every look with its kind and cost, and no other", () => {
		const rows = MILEAGE_REWARDS.map(({ cost, itemId }) => {
			const item = findFlairItem(itemId);
			const kind = item ? FLAIR_KIND_LABEL[item.kind] : "";
			return `| ${plainText(item?.name)} | ${kind} | ${full(cost)} |`;
		});
		expect(page).toContain(`| --- | --- | --- |\n${rows.join("\n")}\n\n`);
	});
});

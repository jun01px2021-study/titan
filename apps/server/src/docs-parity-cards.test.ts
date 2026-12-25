// The Trading cards part of the docs (economy/chests) and the Supply Crate row
// of Where to get it: every set's reward is the one the craft gives (#2038).
import { describe, expect, test } from "bun:test";
import {
	type CrateRewards,
	cardCrate,
	crateSize,
} from "@hype/contracts/card-crate";
import { CARD_SERIES, cardSetSize } from "@/services/inventory/catalog";
import { doc } from "@/testing/docs";

const chests = doc("economy/chests.mdx");
const where = doc("economy/where-to-get-it.mdx");

const count = (crate: readonly CrateRewards[], rarity: string) =>
	crate.find((one) => one.rarity === rarity)?.rewards;

describe("docs: what a card set gives", () => {
	test("a row for every set", () => {
		for (const series of CARD_SERIES) {
			const cards = cardSetSize(series);
			const crate = cardCrate(cards);
			const numbers = ["Uncommon", "Rare", "Epic", "Legendary"].map((rarity) =>
				count(crate, rarity)
			);
			expect(chests).toContain(
				`| ${series.title} | ${cards} | **${crateSize(cards)}** | ${numbers.join(" | ")} |`
			);
		}
	});

	test("the copies of a reward", () => {
		for (const { max, min, rarity } of cardCrate(1)) {
			expect(chests).toContain(
				max > min ? `${rarity} ${min} to ${max}` : `${rarity} ${min}`
			);
		}
	});

	test("Where to get it: the smallest and the biggest crate", () => {
		const sizes = CARD_SERIES.map((series) => crateSize(cardSetSize(series)));
		expect(where).toContain(
			`Always, with ${Math.min(...sizes)} to ${Math.max(...sizes)} rewards by the size of the set`
		);
	});
});

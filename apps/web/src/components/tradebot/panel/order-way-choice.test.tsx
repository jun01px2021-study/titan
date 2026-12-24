/// <reference types="bun" />

// The choice before a trade (#1849), as server markup: both ways are there, and
// the page says why the bot can't send an offer.
import { describe, expect, test } from "bun:test";
import type { BotOffersOff } from "@hype/contracts/bot-exchange";
import { renderToStaticMarkup } from "react-dom/server";

import { OrderWayChoice } from "./order-way-choice";

const LABELS = [
	"Let the bot send an offer (recommended)",
	"I&#x27;ll send it myself",
];

const html = (whyNot: BotOffersOff | null) =>
	renderToStaticMarkup(
		<OrderWayChoice
			onWay={() => undefined}
			way={whyNot ? "self" : "bot"}
			whyNot={whyNot}
		/>
	);

describe("who sends the Steam offer", () => {
	test("both ways can be picked while the bot sends offers", () => {
		const page = html(null);
		for (const label of LABELS) {
			expect(page).toContain(label);
		}
		expect(page).toContain('data-order-way="bot"');
		expect(page).toContain("You only accept it on Steam.");
	});

	test.each([
		["busy", "The bot is busy with another trade."],
		["off", "send offers at the moment."],
		["offline", "The bot is offline"],
	] as const)("%s: says why, and the own way stays", (whyNot, words) => {
		const page = html(whyNot);
		for (const label of LABELS) {
			expect(page).toContain(label);
		}
		expect(page).toContain(words);
		expect(page).toContain('data-order-way="self"');
		expect(page).not.toContain("You only accept it on Steam.");
	});
});

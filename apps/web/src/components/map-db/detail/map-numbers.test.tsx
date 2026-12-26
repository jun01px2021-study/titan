import { describe, expect, test } from "bun:test";
import type { MapTotals } from "@hype/contracts/maps";
import { renderToStaticMarkup } from "react-dom/server";

import { MapNumbers } from "./map-numbers";

const totals = (rounds: number): MapTotals => ({
	captures: 0,
	deaths: 0,
	kills: 0,
	peakPlayers: 11,
	rounds,
	roundSecondsAvg: rounds > 0 ? 300 : 0,
	secondsPlayed: 36_000,
	sessions: 40,
	uniquePlayers: 25,
	wins: { blu: 0, red: rounds, stalemate: 0 },
});

const page = (rounds: number) =>
	renderToStaticMarkup(
		<MapNumbers
			detail={{ allTime: totals(rounds), last30Full: totals(rounds) }}
		/>
	);

describe("the map in numbers", () => {
	test("a map with rounds shows them and their mean length", () => {
		const html = page(4);
		expect(html).toContain("Rounds");
		expect(html).toContain("Mean round");
		expect(html).not.toContain("Most players at once");
	});

	test("a played map without recorded rounds never says 0 rounds", () => {
		const html = page(0);
		expect(html).not.toContain("Rounds");
		expect(html).not.toContain("Mean round");
		expect(html).toContain("Most players at once");
		expect(html).toContain("Hours played");
	});
});

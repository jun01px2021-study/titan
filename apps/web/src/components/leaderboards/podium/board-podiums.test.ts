import { describe, expect, test } from "bun:test";
import type { CountryRow, OverallRow } from "@hype/contracts/stats";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
	CountryPodium,
	countryPodiumEntries,
	OverallPodium,
	overallPodiumEntries,
} from "./board-podiums";

/** The worn 3D merc asks for its look through React Query. */
const withQueries = (node: ReactNode) =>
	createElement(QueryClientProvider, { client: new QueryClient() }, node);

const player = (i: number) => ({
	avatar: `https://avatars.steamstatic.com/${i}_full.jpg`,
	name: `Player ${i}`,
	nameColor: "",
	steamId: `7656119800000000${i}`,
});

const overall = (i: number, score: number): OverallRow => ({
	assists: 0,
	battlepassKillingCamp: 0,
	battlepassTourOfDestruction: 0,
	contractsCompleted: 0,
	country: { code: "SG", name: "Singapore" },
	credits: 0,
	deaths: 0,
	gems: 0,
	kdr: 0,
	kills: 0,
	level: 1,
	player: player(i),
	questsCompleted: 0,
	rank: i,
	roundsWon: 0,
	score,
});

const country = (
	code: string | null,
	name: string,
	values: { averageScore: number; players: number; score: number }
): CountryRow => ({
	assists: 0,
	battlepassKillingCamp: 0,
	contractsCompleted: 0,
	credits: 0,
	deaths: 0,
	gems: 0,
	kdr: 0,
	kills: 0,
	level: 1,
	questsCompleted: 0,
	rank: 1,
	region: null,
	roundsWon: 0,
	topPlayer: null,
	...values,
	code,
	name,
});

describe("overallPodiumEntries", () => {
	test("the first three rows stand on the podium with their profile and score", () => {
		const first = overall(1, 246_400);
		const rows = [
			first,
			overall(2, 245_600),
			overall(3, 241_400),
			overall(4, 229_000),
		];
		const entries = overallPodiumEntries(rows);
		expect(entries.map((e) => e.rank)).toEqual([1, 2, 3]);
		expect(entries[0]).toMatchObject({
			avatarUrl: first.player.avatar,
			href: `/u/${first.player.steamId}`,
			name: "Player 1",
			steamId: first.player.steamId,
			value: "246.4K score",
		});
	});

	test("an empty board has no podium at all", () => {
		expect(overallPodiumEntries([])).toEqual([]);
		expect(
			renderToStaticMarkup(createElement(OverallPodium, { rows: [] }))
		).toBe("");
	});

	test("a board of two shows two places", () => {
		const html = renderToStaticMarkup(
			withQueries(
				createElement(OverallPodium, {
					rows: [overall(1, 900), overall(2, 800)],
				})
			)
		);
		expect(html).toContain("Top three by score");
		expect(html).toContain('data-rank="1"');
		expect(html).toContain('data-rank="2"');
		expect(html).not.toContain('data-rank="3"');
		// Each player stands as their own merc; the standee holds the spot
		// until the worn look arrives.
		expect(html.match(/class="podium-merc"/g)).toHaveLength(2);
		// In the merc's own box from the first paint, so the page does not move
		// when he comes (#1459).
		expect(html.match(/class="podium-merc-stage"/g)).toHaveLength(2);
	});
});

describe("countryPodiumEntries", () => {
	const rows = [
		country("US", "United States", {
			averageScore: 163_100,
			players: 7,
			score: 1_100_000,
		}),
		country("SG", "Singapore", {
			averageScore: 185_300,
			players: 2,
			score: 370_700,
		}),
		country(null, "Unknown", { averageScore: 10, players: 1, score: 10 }),
	];

	test("flags, the country board link and the ranking's value", () => {
		const entries = countryPodiumEntries(rows, "score");
		expect(entries[0]).toMatchObject({
			flagCode: "US",
			href: "/leaderboards/career?country=US",
			name: "United States",
			rank: 1,
			value: "1.1M XP",
		});
		const values = (by: "players" | "averageScore") =>
			countryPodiumEntries(rows, by).map((e) => e.value);
		expect(values("players")).toEqual(["7 players", "2 players", "1 player"]);
		expect(values("averageScore")).toEqual([
			"163.1K XP average",
			"185.3K XP average",
			"10 XP average",
		]);
	});

	test("a country without a code has no board to open", () => {
		const third = countryPodiumEntries(rows, "score").find((e) => e.rank === 3);
		expect(third?.href).toBeUndefined();
		expect(third?.flagCode).toBeNull();
	});

	test("the kicker names the chosen ranking", () => {
		const html = renderToStaticMarkup(
			createElement(CountryPodium, { by: "averageScore", rows })
		);
		expect(html).toContain("Top three by average XP");
		expect(html).toContain("United States");
	});
});

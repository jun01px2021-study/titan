// Reads that must not go over every profile (#1459): the random bot names are
// a sample, and the nations board is the website's country standings.
import { beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { mongoose, ProfileModel } from "@hype/db";

import { countryStandings } from "../../stats/standings";
import { randomNames } from "./random-names";
import { leaderboardNations } from "./reads";
import { A, B, C, resetPlayersChat, setupPlayersChat } from "./testing";

const player = (steamId: string, fields: Record<string, unknown>) =>
	ProfileModel.create({
		steamId,
		userId: new mongoose.Types.ObjectId(),
		...fields,
	});

beforeAll(async () => {
	await setupPlayersChat();
}, 120_000);

beforeEach(async () => {
	await resetPlayersChat();
});

describe("random names", () => {
	test("every player with a name can come, one without never does", async () => {
		await player(A, { name: "Alpha" });
		await player(B, { name: "Bravo" });
		await player(C, { name: "Charlie" });
		await ProfileModel.updateOne({ steamId: C }, { $set: { name: "" } });

		expect((await randomNames(10)).sort()).toEqual(["Alpha", "Bravo"]);
		expect(await randomNames(1)).toHaveLength(1);
	});
});

describe("nations", () => {
	test("are the website's standings, not a count of their own", async () => {
		await player(A, { country: "DE", name: "Alpha", score: 500 });
		const [first] = await countryStandings();
		expect(first).toMatchObject({ code: "DE", players: 1 });

		// Not in the hourly copy yet: a count of its own would find this one.
		await player(B, { country: "DE", name: "Bravo", score: 700 });
		expect(await leaderboardNations()).toEqual([
			{
				code: "DE",
				name: first?.name ?? "",
				players: 1,
				rank: 1,
				score: 500,
			},
		]);
	});
});

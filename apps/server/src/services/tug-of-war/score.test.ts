// The sums of Black vs White (#380) without the database.
import { describe, expect, test } from "bun:test";
import { mongoose } from "@hype/db";

import { endLine, scoreLine, startLine } from "./chat";
import { addUp, nextStep, PLAY_XP, resultOf, rewardedSides } from "./score";

const at = (seconds: number) => new Date(1_800_000_000_000 + seconds * 1000);
const teams = (black: [number, number], white: [number, number]) => ({
	black: { active: black[0], xp: black[1] },
	white: { active: white[0], xp: white[1] },
});

describe("which XP counts", () => {
	test("XP for playing does; packs, casino and the site do not", () => {
		for (const reason of ["game:kill", "game:roundWon", "game:timePlayed"]) {
			expect(PLAY_XP.test(reason)).toBe(true);
		}
		for (const reason of [
			"game:store.use.expPack",
			"game:casino.win",
			"inventory.use.exppack",
			"farm.harvest",
			"site:kill",
		]) {
			expect(PLAY_XP.test(reason)).toBe(false);
		}
	});

	test("only of players with a side, from the moment they picked it", () => {
		const player = new mongoose.Types.ObjectId();
		const stranger = new mongoose.Types.ObjectId();
		const row = (userId: typeof player, seconds: number, delta: number) => ({
			createdAt: at(seconds),
			delta,
			userId,
		});
		const sums = addUp(
			[
				row(player, 9, 1000),
				row(player, 10, 30),
				row(player, 20, 15),
				row(player, 21, -500),
				row(stranger, 20, 30),
			],
			new Map([[String(player), at(10)]])
		);
		expect([...sums]).toEqual([[String(player), 45]]);
	});
});

describe("nextStep", () => {
	test("stays behind the clock, goes in steps and stops at the end", () => {
		const event = { endsAt: at(3600), foldedTo: at(0) };
		expect(nextStep(event, at(60))).toBeNull();
		expect(nextStep(event, at(75))).toBeNull();
		expect(nextStep(event, at(135))).toEqual(at(60));
		expect(nextStep(event, at(7200))).toEqual(at(300));
		expect(
			nextStep({ endsAt: at(3600), foldedTo: at(3500) }, at(7200))
		).toEqual(at(3600));
		expect(
			nextStep({ endsAt: at(3600), foldedTo: at(3600) }, at(7200))
		).toBeNull();
	});
});

describe("the result", () => {
	test("XP per player decides, not the size of a side", () => {
		expect(resultOf(teams([100, 100_000], [10, 20_000]))).toBe("white");
		expect(resultOf(teams([10, 20_000], [100, 100_000]))).toBe("black");
	});

	test("a draw rewards both sides, an empty event nobody", () => {
		expect(resultOf(teams([10, 500], [10, 500]))).toBe("draw");
		expect(resultOf(teams([0, 0], [0, 0]))).toBeNull();
		expect(rewardedSides("draw")).toEqual(["black", "white"]);
		expect(rewardedSides("white")).toEqual(["white"]);
		expect(rewardedSides(null)).toEqual([]);
	});
});

describe("the game chat", () => {
	test("says the lead, and a name cannot colour the line", () => {
		const line = scoreLine(
			"{red}Winter // pull",
			teams([10, 50_000], [10, 20_000])
		);
		expect(line).toContain("Black leads by 3,000 XP a player");
		expect(line).not.toContain("{red}");
		expect(line).not.toContain("//");
	});

	test("every line fits the chat", () => {
		const name = "W".repeat(60);
		for (const line of [
			startLine(name),
			scoreLine(name, teams([10, 9_000_000], [0, 0])),
			endLine(name, "white"),
			endLine(name, "draw"),
			endLine(name, null),
		]) {
			expect(line.length).toBeLessThanOrEqual(250);
		}
	});
});

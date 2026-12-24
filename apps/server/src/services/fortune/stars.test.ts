// Fort Fortune's stars against a real replica set (#1921): what gives one (a
// landed attack, a finished map, the daily goal), the limits that keep an
// attack star from being farmed, that a star is never taken away or given
// twice, and that the leaderboard counts the same total as the game.
import { beforeEach, describe, expect, test } from "bun:test";
import {
	fortuneAttackResultSchema,
	fortuneSpinResultSchema,
} from "@hype/contracts/fortune";
import { FORTUNE_RULES } from "@hype/contracts/fortune-catalog";
import { utcDay } from "@hype/contracts/utc-day";
import { FortuneBoardModel } from "@hype/db";

import { setupTestDb } from "../commerce/test-helpers";
import {
	attackFortune,
	buildFortune,
	getFortune,
	spinFortune,
} from "./fortune";
import { fortuneLeaderboard } from "./leaderboard";
import {
	at,
	BLANK,
	type BoardSetup,
	boardOf,
	built,
	DAY_MS,
	hitBy,
	onlyCodes,
	opts,
	type Player,
	pendingAttack,
	player,
	race,
	resetFortune,
	rival,
	rolls,
	setBoard,
	T0,
} from "./test-helpers";

setupTestDb("fortune-stars");
beforeEach(resetFortune);

const GOAL = FORTUNE_RULES.dailyGoalSpins;
const TODAY = utcDay(T0);

/** `me` lands (or loses to an Uber) an attack on `target`. */
async function attackOn(
	me: Player,
	target: Player,
	now = T0,
	fields: BoardSetup = {}
) {
	await setBoard(me, {
		...fields,
		pending: pendingAttack(target.userId, 1, now),
	});
	return attackFortune(me.id, "red-fort", opts(now));
}

const blankSpin = (p: Player, bet = 1, now = T0) =>
	spinFortune(p.id, bet, opts(now, rolls(BLANK)));

describe("an attack that lands", () => {
	test("gives a star, saved in the stored total too", async () => {
		const me = await player();
		const result = await attackOn(me, await rival());
		fortuneAttackResultSchema.parse(result);
		expect(result.starsEarned).toBe(FORTUNE_RULES.attackStars);
		expect(result.state.stars).toBe(FORTUNE_RULES.attackStars);
		expect(result.state.attackStars).toEqual({
			cap: FORTUNE_RULES.attackStarsPerDay,
			count: FORTUNE_RULES.attackStars,
		});
		expect(await boardOf(me.userId)).toMatchObject({
			stars: FORTUNE_RULES.attackStars,
			starsEarned: FORTUNE_RULES.attackStars,
		});
	});

	test("gives none when an Uber blocks it", async () => {
		const me = await player();
		const result = await attackOn(me, await rival({ shields: 1 }));
		expect(result.blocked).toBe(true);
		expect(result.starsEarned).toBe(0);
		expect(result.state.stars).toBe(0);
	});

	test("gives one a week for the same player", async () => {
		const me = await player();
		const target = await rival();
		await hitBy(me, target, at(-DAY_MS));
		expect((await attackOn(me, target)).starsEarned).toBe(0);

		const other = await rival();
		await hitBy(me, other, at(-7 * DAY_MS));
		expect((await attackOn(me, other)).starsEarned).toBe(1);
	});

	test("gives a few a day, then pays coins only until tomorrow", async () => {
		const me = await player();
		const full = {
			attackStarDay: TODAY,
			attackStarsToday: FORTUNE_RULES.attackStarsPerDay,
		};
		const over = await attackOn(me, await rival(), T0, full);
		expect(over.starsEarned).toBe(0);
		expect(over.coinsWon).toBe(FORTUNE_RULES.attackHitCoins);
		expect(over.state.attackStars.count).toBe(FORTUNE_RULES.attackStarsPerDay);

		const next = await attackOn(me, await rival(), at(DAY_MS));
		expect(next.starsEarned).toBe(1);
		expect(next.state.attackStars.count).toBe(1);
	});

	test("sent three times at once gives one star", async () => {
		const me = await player();
		const target = await rival();
		await setBoard(me, { pending: pendingAttack(target.userId) });
		const { codes, ok } = await race(3, () =>
			attackFortune(me.id, "red-fort", opts(T0))
		);
		expect(ok).toBe(1);
		onlyCodes(codes, ["NO_PENDING_ATTACK", "FORTUNE_BUSY"]);
		expect((await boardOf(me.userId))?.stars).toBe(FORTUNE_RULES.attackStars);
	});
});

describe("the daily goal", () => {
	test("gives its stars on the spin that reaches it, once a day", async () => {
		const p = await player();
		await setBoard(p, { goalDay: TODAY, goalSpins: GOAL - 3 });
		const early = await blankSpin(p, 2);
		expect(early.starsEarned).toBe(0);
		expect(early.state.goal).toMatchObject({ done: false, spins: GOAL - 1 });

		const reached = await blankSpin(p, 2);
		fortuneSpinResultSchema.parse(reached);
		expect(reached.starsEarned).toBe(FORTUNE_RULES.dailyGoalStars);
		expect(reached.state.goal).toEqual({
			done: true,
			spins: GOAL,
			stars: FORTUNE_RULES.dailyGoalStars,
			target: GOAL,
		});

		const after = await blankSpin(p, 5);
		expect(after.starsEarned).toBe(0);
		expect(after.state.stars).toBe(FORTUNE_RULES.dailyGoalStars);
	});

	test("starts again on the next UTC day", async () => {
		const p = await player();
		await setBoard(p, { goalDay: TODAY, goalSpins: GOAL });
		const { state } = await blankSpin(p, 1, at(DAY_MS));
		expect(state.goal).toMatchObject({ done: false, spins: 1 });
		expect(state.stars).toBe(0);
	});

	test("reached by parallel spins gives its stars once", async () => {
		const p = await player();
		await setBoard(p, { goalDay: TODAY, goalSpins: GOAL - 1 });
		const { codes, ok } = await race(4, () => blankSpin(p));
		expect(ok).toBeGreaterThanOrEqual(1);
		onlyCodes(codes, ["FORTUNE_BUSY"]);
		expect(await boardOf(p.userId)).toMatchObject({
			goalSpins: GOAL - 1 + ok,
			stars: FORTUNE_RULES.dailyGoalStars,
			starsEarned: FORTUNE_RULES.dailyGoalStars,
		});
	});
});

describe("a finished map", () => {
	test("gives its stars once, and the next map keeps the total", async () => {
		const p = await player();
		await setBoard(p, {
			coins: 1_000_000,
			landmarks: built(3, 3, 3, 3, 2),
			starsEarned: 4,
		});
		const { mapComplete, starsEarned, state } = await buildFortune(
			p.id,
			"intel-room",
			opts(T0)
		);
		expect(mapComplete).toBe(true);
		expect(starsEarned).toBe(FORTUNE_RULES.mapFinishStars);
		expect(state.map.index).toBe(1);
		expect(state.stars).toBe(15 + 4 + FORTUNE_RULES.mapFinishStars);
	});
});

describe("what a player has", () => {
	test("a board from before these stars counts what it built and finished", async () => {
		const p = await rival({
			landmarks: built(3, 2, 0, 0, 0),
			mapIndex: 1,
			mapsDone: 1,
		});
		await FortuneBoardModel.collection.updateOne(
			{ userId: p.userId },
			{
				$unset: {
					attackStarDay: "",
					attackStarsToday: "",
					goalDay: "",
					goalSpins: "",
					starsEarned: "",
				},
			}
		);
		const state = await getFortune(p.id, opts(T0));
		expect(state.stars).toBe(25);
		expect(state.attackStars.count).toBe(0);
		expect(state.goal).toMatchObject({ done: false, spins: 0 });
		expect((await blankSpin(p)).state.stars).toBe(25);
		expect((await boardOf(p.userId))?.stars).toBe(25);
	});

	test("no attack takes a star, and a rebuilt stage gives none", async () => {
		const target = await rival({ coins: 1_000_000, starsEarned: 6 });
		await attackOn(await player(), target);
		// The second hit on a damaged landmark knocks its stage down.
		await attackOn(await player(), target);
		const hurt = await boardOf(target.userId);
		expect(hurt?.landmarks[0]?.stage).toBe(0);
		expect(hurt?.stars).toBe(9);

		const { state } = await buildFortune(target.id, "red-fort", opts(T0));
		expect(state.map.landmarks[0]?.stage).toBe(1);
		expect(state.stars).toBe(9);
	});

	test("the leaderboard counts every star", async () => {
		const builder = await rival({ landmarks: built(3, 0, 0, 0, 0) });
		const fighter = await rival({
			landmarks: built(1, 0, 0, 0, 0),
			starsEarned: 7,
		});
		const board = await fortuneLeaderboard(builder.id);
		expect(board.rows.map((r) => [r.player.steamId, r.stars])).toEqual([
			[fighter.steamId, 8],
			[builder.steamId, 3],
		]);
		expect(board.me).toEqual({ rank: 2, stars: 3 });
		expect((await getFortune(fighter.id, opts(T0))).stars).toBe(8);
	});
});

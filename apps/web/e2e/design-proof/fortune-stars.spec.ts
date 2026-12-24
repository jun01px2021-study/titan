// More ways to earn stars in Fort Fortune (#1921): the daily goal on the
// machine, the spin that reaches it, an attack that lands, and the list of
// everything that gives a star. The game is played on the real page; only the
// spins used before the walk and the waiting attack are set in the database.
import { expect, test } from "@playwright/test";

import { ROLE_USERS } from "../env";
import { clickUntil } from "../flows/helpers";
import { SLOW } from "../social-proof/kit";
import { inDatabase } from "../two-step/kit";
import { enter, shoot } from "./kit";

const GAME = "/arcade/fortune";
const PEOPLE = { KEY: ROLE_USERS.user2, OTHER: ROLE_USERS.user };

/** Both players on a fresh map, the walk's own with GOAL spins used today. */
const SET_BOARDS = `
	const { fortuneNewBoard } = await import("@hype/contracts/fortune-board");
	const { utcDay } = await import("@hype/contracts/utc-day");
	const { coreFields } = await import("./src/services/fortune/board");
	const now = new Date();
	const ago = (hours) => new Date(now.getTime() - hours * 3_600_000);
	const other = await db.UserModel.findOne({
		steamId: demoSteamId(
			DEMO_PEOPLE.findIndex((p) => p.key === process.env.OTHER)
		),
	});
	const pair = [user._id, other._id];
	await db.FortuneHitModel.deleteMany({
		$or: [{ attackerId: { $in: pair } }, { targetId: { $in: pair } }],
	});
	await db.UserModel.collection.updateOne(
		{ _id: user._id },
		{ $set: { ageBracket: "18plus" } }
	);
	const landmarks = [2, 1, 1, 0, 0].map((stage) => ({ damaged: false, stage }));
	const board = {
		...fortuneNewBoard(now.getTime()),
		checkInDay: utcDay(now),
		coins: 1500,
		landmarks,
	};
	const play = {
		firstSpinAt: ago(72),
		hitsUnread: 0,
		lastHitAt: null,
		lastSpinAt: ago(1),
		pending: null,
	};
	const save = (who, core) =>
		db.FortuneBoardModel.updateOne(
			{ userId: who._id },
			{ $set: { ...coreFields(core), ...play, steamId: who.steamId } },
			{ upsert: true }
		);
	await save(other, board);
	await save(user, {
		...board,
		goalDay: utcDay(now),
		goalSpins: Number(process.env.GOAL),
	});
`;
/** Three rockets came up: the attack on the other player waits. */
const WAITING_ATTACK = `
	const other = await db.UserModel.findOne({
		steamId: demoSteamId(
			DEMO_PEOPLE.findIndex((p) => p.key === process.env.OTHER)
		),
	});
	const now = new Date();
	await db.FortuneBoardModel.updateOne(
		{ userId: user._id },
		{
			$set: {
				pending: {
					bet: 1,
					crates: [],
					expiresAt: new Date(now.getTime() + 20 * 60_000),
					id: new db.mongoose.Types.ObjectId(),
					kind: "attack",
					opened: [],
					startedAt: now,
					stash: 0,
					targetId: other._id,
				},
			},
		}
	);
`;

const setBoards = (goal: number) =>
	inDatabase("set the boards", SET_BOARDS, { ...PEOPLE, GOAL: String(goal) });

interface Game {
	attackStars: { count: number };
	goal: { done: boolean; spins: number };
	stars: number;
}

test("Fort Fortune: the daily goal and a landed attack give stars (#1921)", async ({
	browser,
}) => {
	test.setTimeout(300_000);
	const { api, context, page } = await enter(browser, "user2");
	const machine = page.getByRole("region", { name: "Slot machine" });
	const game = async () => (await api.get<Game>("/api/fortune")).body;

	await test.step("the daily goal in progress", async () => {
		setBoards(12);
		await page.goto(GAME);
		const goal = machine.getByText("Daily goal: 12 of 30 spins");
		await expect(goal).toBeVisible(SLOW);
		expect((await game()).stars).toBe(4);
		await shoot(page, "1921-goal", goal);
	});

	await test.step("the spin that reaches it", async () => {
		setBoards(29);
		await page.reload();
		await expect(machine.getByText("Daily goal: 29 of 30 spins")).toBeVisible(
			SLOW
		);
		const done = machine.getByText("Daily goal done", { exact: true });
		await clickUntil(machine.getByRole("button", { name: /^Spin/ }), done);
		expect(await game()).toMatchObject({ goal: { done: true }, stars: 6 });
		await shoot(page, "1921-goal-done", done);
	});

	await test.step("an attack that lands", async () => {
		// Whatever the spin rolled, this attack is the one that waits.
		inDatabase("make an attack wait", WAITING_ATTACK, PEOPLE);
		await page.reload();
		const attack = page.getByRole("region", { name: /^Attack / });
		await expect(attack).toBeVisible(SLOW);
		await attack
			.getByRole("button", { name: /^Attack / })
			.first()
			.click();
		const card = attack.getByRole("status");
		await expect(card).toContainText("Direct hit", SLOW);
		await expect(card).toContainText("+1 star");
		await shoot(page, "1921-attack-star", card);
		expect(await game()).toMatchObject({ attackStars: { count: 1 }, stars: 7 });
		await card.getByRole("button", { name: "Continue" }).click();
		await expect(attack).toBeHidden(SLOW);
	});

	await test.step("everything that gives a star", async () => {
		const sheet = page.getByRole("dialog", { name: "What pays" });
		await clickUntil(machine.getByRole("button", { name: "What pays" }), sheet);
		const how = sheet.getByRole("region", { name: "How to earn stars" });
		await expect(how.getByRole("listitem")).toHaveCount(4);
		await expect(how.getByText("1 so far today")).toBeVisible();
		await shoot(page, "1921-rules", how);
	});
	await context.close();
});

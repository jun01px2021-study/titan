// A campaign's leaderboard opens in the sheet of its steps (#2020) and lists
// only the players who completed the campaign: one with finishers, and one
// that players only started.
import { expect, type Locator, test } from "@playwright/test";

import { SLOW } from "../social-proof/kit";
import { inDatabase } from "../two-step/kit";
import { enter, shoot } from "./kit";

const DONE = "Robot Wrecker";
const STARTED = "Harvest Moon Trials";

/**
 * Eight players on every step of DONE: five did them all, three only the
 * first. Two of them do the first step of STARTED.
 */
const PLAY = `
	const HOUR = 3_600_000;
	const people = await db.UserModel.find({
		steamId: { $in: DEMO_PEOPLE.slice(10, 18).map((_, i) => demoSteamId(i + 10)) },
	}).sort({ steamId: 1 }).lean();
	const now = Date.now();
	const play = async (name, players, stepsOf) => {
		const set = await db.ChallengeSetModel.findOne({ name }).lean();
		const steps = await db.ChallengeModel.find({ setId: set._id }).sort({ _id: 1 }).lean();
		for (const [i, person] of players.entries()) {
			for (const [n, step] of steps.entries()) {
				const done = n < stepsOf(i, steps.length);
				await db.UserChallengeModel.updateOne(
					{ challengeId: step._id, userId: person._id },
					{ $set: {
						completedAt: done ? new Date(now - (60 - i * 7 - n) * HOUR) : null,
						progress: done ? step.points : 0,
						receivedAt: new Date(now - (90 - i * 3) * HOUR),
						setId: set._id,
						status: done ? "completed" : "active",
						steamId: person.steamId,
					} },
					{ upsert: true }
				);
			}
		}
	};
	await play(process.env.DONE, people, (i, all) => (i < 5 ? all : 1));
	await play(process.env.STARTED, people.slice(0, 2), () => 1);
`;

test("a campaign's leaderboard is a sheet with only who completed it", async ({
	browser,
}) => {
	test.setTimeout(300_000);
	const { context, page } = await enter(browser, "user2");
	inDatabase("play the campaigns", PLAY, { DONE, KEY: "u07", STARTED });
	const sheet = page.getByRole("dialog");

	const open = async (name: string): Promise<Locator> => {
		await page.goto("/contracts/campaign?show=all");
		await page
			.locator("nav [data-set]")
			.filter({ hasText: name, visible: true })
			.click(SLOW);
		const campaign = page.getByRole("region", { exact: true, name });
		await campaign
			.getByRole("button", { exact: true, name: "Leaderboard" })
			.click(SLOW);
		await expect(
			sheet.getByRole("heading", { exact: true, name: "Leaderboard" })
		).toBeVisible(SLOW);
		await expect(sheet.getByText(name, { exact: true })).toBeVisible();
		return sheet;
	};

	await test.step("only the five who completed it, first one first", async () => {
		const board = await open(DONE);
		await expect(
			board.getByText("5 players completed this campaign")
		).toBeVisible(SLOW);
		await expect(board.getByRole("listitem")).toHaveCount(5);
		await expect(board.getByText(/%|in progress/i)).toHaveCount(0);
		await shoot(page, "2020-finishers");
	});

	await test.step("a campaign that nobody completed says so", async () => {
		const board = await open(STARTED);
		await expect(
			board.getByText("Nobody has completed this campaign yet.")
		).toBeVisible(SLOW);
		await expect(board.getByRole("listitem")).toHaveCount(0);
		await shoot(page, "2020-nobody");
	});
	await context.close();
});

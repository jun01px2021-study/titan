// Bets on the outcome of a vote (#397): staff turn them on for one vote, two
// players bet on different options, the vote ends and the winner gets the pool.
// The scheduler is off in e2e, so an admin runs the real job. The database is
// only used to let the vote end. Lucky Coins are reset on Sunday 00:00 UTC, so
// this cannot run in the last hours before that.
import { expect, test } from "@playwright/test";

import { ROLE_USERS } from "../env";
import { type Api, openSession, runId } from "../flows/helpers";
import { SLOW, write } from "../social-proof/kit";
import { inDatabase } from "../two-step/kit";
import { coinsAt, dialogWith, enter, giveCoins, shoot } from "./kit";

const YES = "Yes, twice a week";
const NO = "No, day maps only";
const VOTES = "/api/workshop/votes";
const HOUR = 3_600_000;

/** As if the vote had been made four hours earlier. */
const VOTE_OVER = `
	const { ObjectId } = db.mongoose.Types;
	const id = new ObjectId(process.env.VOTE_ID);
	const ago = (hours) => new Date(Date.now() - hours * 3_600_000);
	await db.VoteModel.collection.updateOne(
		{ _id: id },
		{ $set: { createdAt: ago(4), endsAt: ago(1) } }
	);
	const { matchedCount } = await db.VoteBetPoolModel.collection.updateOne(
		{ status: "open", voteId: id },
		{ $set: { closesAt: ago(2), endsAt: ago(1) } }
	);
	if (matchedCount !== 1) {
		throw new Error("no open bets on this vote");
	}
`;

const coinsOf = (api: Api) => coinsAt(api, "votebet");

/** A vote with an end date. It costs its author one Voting Ticket. */
async function makeVote(api: Api, title: string): Promise<string> {
	const found = await api.get<{ items: { id: string; name: string }[] }>(
		"/api/commerce/shop/items?search=Voting%20Ticket"
	);
	const ticket = found.body.items.find(({ name }) => name === "Voting Ticket");
	await write(api, "POST", "/api/commerce/shop/buy", { itemId: ticket?.id });
	const { id } = await write<{ id: string }>(api, "POST", VOTES, {
		endsAt: new Date(Date.now() + 3 * HOUR).toISOString(),
		options: [YES, NO],
		title,
	});
	return id;
}

test("Bets on a vote: on by staff, two bets, the winner is paid (#397)", async ({
	browser,
}) => {
	test.setTimeout(420_000);
	giveCoins("user", "user2");
	const staff = await enter(browser, "mod");
	const { api, context, page } = await enter(browser, "user2");
	const other = await openSession(browser, "user");
	const title = `More night maps ${runId()}`;
	const id = await makeVote(staff.api, title);
	const vote = `/forum/votes/${id}`;
	const bets = page.locator("section", {
		has: page.getByRole("heading", { exact: true, name: "Bets" }),
	});

	await test.step("no bets until staff turn them on", async () => {
		await page.goto(vote);
		await expect(
			page.getByRole("heading", { level: 1, name: title })
		).toBeVisible(SLOW);
		await expect(bets).toHaveCount(0);
		await expect(page.getByRole("button", { name: /Turn bets/ })).toHaveCount(
			0
		);
		await staff.page.goto(vote);
		const on = staff.page.getByRole("button", { name: "Turn bets on" });
		await expect(on).toBeVisible(SLOW);
		await shoot(staff.page, "397-staff-off", on);
		const off = staff.page.getByRole("button", { name: "Turn bets off" });
		await expect(async () => {
			if (await on.isVisible()) {
				await on.click();
			}
			await expect(off).toBeVisible({ timeout: 5000 });
		}).toPass({ timeout: 30_000 });
		await shoot(staff.page, "397-staff-on", off);
	});

	const before = await coinsOf(api);
	const otherBefore = await coinsOf(other.api);
	await test.step("a player bets on the page", async () => {
		await page.reload();
		await expect(bets).toBeVisible(SLOW);
		await shoot(page, "397-options", bets);
		const bet = bets.getByRole("button", { exact: true, name: "Bet" });
		await expect(async () => {
			await bets.getByText(YES).click();
			await expect(bet).toBeEnabled({ timeout: 3000 });
		}).toPass({ timeout: 30_000 });
		await bet.click();
		const ask = dialogWith(page, `Bet on "${YES}"`);
		await ask.getByRole("textbox", { name: "Lucky coins" }).fill("10");
		await shoot(page, "397-amount");
		await ask.getByRole("button", { exact: true, name: "Bet" }).click();
		await expect(bets.getByText(/^Your bet:/)).toBeVisible(SLOW);
		expect(await coinsOf(api)).toBe(before - 10);
		await shoot(page, "397-my-bet", bets);
	});

	await test.step("another player bets on the other option", async () => {
		const { body } = await other.api.get<{
			options: { id: string; text: string }[];
		}>(`${VOTES}/${id}`);
		const idOf = (text: string) =>
			body.options.find((option) => option.text === text)?.id;
		await write(other.api, "POST", `${VOTES}/${id}/bets`, {
			coins: 20,
			optionId: idOf(NO),
		});
		// One bet stays on its option.
		const moved = await other.api.send("POST", `${VOTES}/${id}/bets`, {
			coins: 5,
			optionId: idOf(YES),
		});
		expect(moved.status).toBe(409);
		// The most votes win, not the most coins.
		await write(api, "POST", `${VOTES}/${id}/ballots`, {
			optionIds: [idOf(YES)],
		});
	});

	await test.step("the vote ends and the winner gets the pool", async () => {
		inDatabase("end the vote", VOTE_OVER, {
			KEY: ROLE_USERS.mod,
			VOTE_ID: id,
		});
		const admin = await openSession(browser, "admin");
		for (const run of [1, 2]) {
			// The second run finds nothing to pay.
			const { body } = await admin.api.send(
				"POST",
				"/api/jobs/settle-vote-bets/run"
			);
			expect(JSON.stringify(body), `run ${run}`).toContain('"status":"ok"');
			expect(await coinsOf(api)).toBe(before + 20);
			expect(await coinsOf(other.api)).toBe(otherBefore - 20);
		}
		await admin.context.close();
		await page.reload();
		await expect(bets.getByText(`"${YES}" won.`)).toBeVisible(SLOW);
		await shoot(page, "397-won", bets);
	});
	await other.context.close();
	await staff.context.close();
	await context.close();
});

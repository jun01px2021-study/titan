// Crash (#155) played once from the switch to the fairness page: hidden while
// its flag is off, a bet cashed out by hand, one that gets out by itself, the
// history and the check of the round's hash. The only thing set in the database
// is the open round: a new draw that climbs long enough for the pictures.
import { crashPayout, crashText } from "@hype/contracts/crash-rules";
import { type Browser, expect, type Page, test } from "@playwright/test";

import { ROLE_USERS } from "../env";
import { type Api, clickUntil, openSession } from "../flows/helpers";
import { SLOW, write } from "../social-proof/kit";
import { inDatabase } from "../two-step/kit";
import { coinsAt, enter, giveCoins, shoot } from "./kit";

const GAME = "/arcade/crash";
const API = "/api/casino/crash";
const FLAG = "/api/admin/flags/crash";
/** The other player's automatic cash-out: 1.20x. */
const AUTO = 120;
const BET = 10;
/** The longest round of the draw below, and the bets before it. */
const ROUND = { timeout: 90_000 };

/** The open Scrap round gets seeds that crash between 8x and 15x. */
const LONG_ROUND = `
	const { crashOfSeeds } = await import("./src/services/casino/crash");
	const { newFairRecord } = await import("./src/services/casino/table-fair");
	const open = { game: "crash", status: "open", table: "scrap" };
	const round = await db.CasinoTableRoundModel.findOne(open).lean();
	if (!round || round.startsAt) {
		throw new Error("no round without bets");
	}
	const draw = () =>
		newFairRecord(round.number, (server, seed) =>
			String(crashOfSeeds(server, seed, round.number))
		);
	let record = draw();
	while (Number(record.result) < 800 || Number(record.result) > 1500) {
		record = draw();
	}
	await db.CasinoTableRoundModel.collection.updateOne(
		{ _id: round._id },
		{ $set: record }
	);
	await db.UserModel.collection.updateMany(
		{ _id: user._id },
		{ $set: { ageBracket: "18plus" } }
	);
`;

interface Seat {
	auto: number | null;
	cashout: number | null;
	coins: number;
	crash: number | null;
	number: number;
	payout: number;
}
interface Table {
	mine: Seat | null;
	round: { hash: string; number: number };
}

const coinsOf = (api: Api) => coinsAt(api, "crash");

/** An admin switches the game; pages follow within half a minute. */
async function switchGame(browser: Browser, page: Page, enabled: boolean) {
	const { api, context } = await openSession(browser, "admin");
	await write(api, "PUT", FLAG, { enabled });
	await context.close();
	await expect(async () => {
		expect((await page.goto(GAME))?.status()).toBe(enabled ? 200 : 404);
	}).toPass({ intervals: [3000], timeout: 60_000 });
}

test("Crash: a round from the bet to the check of its hash (#155)", async ({
	browser,
}) => {
	test.setTimeout(420_000);
	giveCoins("user", "user2");
	const { api, context, page } = await enter(browser, "user2");
	const other = await openSession(browser, "user");
	const main = page.getByRole("main").first();
	const table = async () => (await api.get<Table>(API)).body;
	let hash = "";
	let round = 0;

	// The demo seed turns every flag on (#1424).
	await switchGame(browser, page, false);
	await test.step("players do not see it while the flag is off", async () => {
		expect((await page.goto(GAME))?.status()).toBe(404);
		expect((await api.get(API)).status).toBe(404);
	});

	await switchGame(browser, page, true);
	try {
		await test.step("the table before the first bet", async () => {
			await table();
			inDatabase("draw a long round", LONG_ROUND, { KEY: ROLE_USERS.user2 });
			await page.reload();
			({ hash, number: round } = (await table()).round);
			await expect(main.getByText(hash)).toBeVisible(SLOW);
			await expect(
				main.getByText("The first bet starts the clock")
			).toBeVisible();
			await shoot(page, "155-table");
		});

		const before = await coinsOf(api);
		const otherBefore = await coinsOf(other.api);
		await test.step("a bet by hand and one that gets out by itself", async () => {
			await main
				.getByLabel("Lucky coins", { exact: true })
				.fill(String(BET), SLOW);
			const mine = main.getByText("You are in with");
			await clickUntil(main.getByRole("button", { name: "Place bet" }), mine);
			await write(other.api, "POST", `${API}/bets`, {
				auto: AUTO,
				coins: BET,
				round,
				table: "scrap",
			});
			expect(await coinsOf(api)).toBe(before - BET);
			await shoot(page, "155-bet", mine);
		});

		await test.step("the climb and the cash-out", async () => {
			const out = main.getByRole("button", { name: /^Cash out/ });
			await expect(out).toBeVisible(ROUND);
			await shoot(page, "155-running", out);
			await out.click();
			await expect(main.getByText(/^You cashed out at .+ and get/)).toBeVisible(
				SLOW
			);
		});

		await test.step("the crash, and what both players got", async () => {
			await expect(main.getByText("The last round crashed at")).toBeVisible(
				ROUND
			);
			const result = main.getByText(/^You cashed out at .+ and got/);
			await expect(result).toBeVisible(SLOW);
			await shoot(page, "155-crashed", result);
			const mineOf = async (who: Api) =>
				(await who.get<{ items: Seat[] }>(`${API}/mine`)).body.items[0];
			const seat = await mineOf(api);
			expect(seat).toMatchObject({ auto: null, coins: BET, number: round });
			expect(seat?.payout).toBe(crashPayout(BET, seat?.cashout ?? 0));
			expect(await coinsOf(api)).toBe(before - BET + (seat?.payout ?? 0));
			const paid = crashPayout(BET, AUTO);
			expect(await mineOf(other.api)).toMatchObject({
				cashout: AUTO,
				payout: paid,
			});
			expect(await coinsOf(other.api)).toBe(otherBefore - BET + paid);
		});

		await test.step("the history", async () => {
			await page.goto(`${GAME}/history`);
			await expect(
				main.getByText(/^Cashed out at/).filter({ visible: true })
			).toBeVisible(SLOW);
			await shoot(page, "155-history");
			await page.goto(`${GAME}/history?show=scrap`);
			await expect(main.locator(`a[href$="${hash}"]`)).toBeVisible(SLOW);
		});

		await test.step("the hash from before the bet fits the seeds", async () => {
			await page.goto(`${GAME}/fair?hash=${hash}`);
			await expect(main.getByText("Verified", { exact: true })).toBeVisible(
				SLOW
			);
			const { body } = await api.get<{ computedHash: string; crash: number }>(
				`${API}/verify?hash=${hash}`
			);
			expect(body.computedHash).toBe(hash);
			await expect(main.getByText(crashText(body.crash)).first()).toBeVisible();
			await shoot(page, "155-fair");
		});
	} finally {
		await switchGame(browser, page, false);
	}
	await other.context.close();
	await context.close();
});

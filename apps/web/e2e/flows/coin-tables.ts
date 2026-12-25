// What the rounds of two players at one coin table share (#848): a player at a
// desk and one on a phone, each signed in on a browser of their own, a round
// whose cards are known beforehand, and everything the server told each page.
import type { LedgerItem } from "@hype/contracts/ledger";
import {
	type Browser,
	type BrowserContext,
	expect,
	type Locator,
	type Page,
	type TestInfo,
	test,
} from "@playwright/test";

import { ROLE_USERS, type SessionRole } from "../env";
import { onlyLocal, SLOW } from "../social-proof/kit";
import { inDatabase, signIn } from "../two-step/kit";
import { type Api, me, openSession } from "./helpers";

export type Game = "blackjack" | "poker" | "roulette";

export const SHOTS = process.env.E2E_PROOF_SHOTS === "1";
const DESK = { height: 900, width: 1440 };
const PHONE = { height: 844, width: 390 };
const TEXT_TYPES = ["html", "json", "x-component"];

const GIVE_COINS = `
	const { credit } = await import("@hype/db/lib/wallet");
	await credit(user._id, "luckycoins", Number(process.env.COINS), {
		reason: "seed.demo",
		ref: { type: "Seed" },
	});
`;

/**
 * The open round of a table gets a new fair record with a known result. The hash
 * still fits the seeds, and nobody has bet or been dealt in yet.
 */
const STACK_ROUND = `
	const { newFairRecord } = await import("./src/services/casino/table-fair");
	const { newPokerRecord } = await import("./src/services/casino/poker-fair");
	const cards = await import("./src/services/casino/blackjack-test-deck");
	const poker = await import("./src/services/casino/poker-test-deck");
	const { GAME: game, TABLE: table } = process.env;
	const ask = JSON.parse(process.env.ASK);
	const round = await db.CasinoTableRoundModel.findOne({
		game,
		status: "open",
		table,
	}).lean();
	if (!round || round.closesAt) {
		throw new Error("no " + game + " round without players");
	}
	const make = {
		blackjack: () => newFairRecord(round.number, cards.stackDeck(ask)),
		poker: () => newPokerRecord(round.number, poker.stackDeck(ask)),
		roulette: () => newFairRecord(round.number, String(ask)),
	};
	const record = make[game]();
	const { modifiedCount } = await db.CasinoTableRoundModel.collection.updateOne(
		{ _id: round._id, closesAt: null, status: "open" },
		{ $set: record }
	);
	if (modifiedCount !== 1) {
		throw new Error("the " + game + " round has begun");
	}
	console.log("seed=" + record.serverSeed);
`;
const SEED = /seed=([0-9a-f]+)/;

/**
 * Chooses the cards or the number of the open round, before anybody bets.
 * Returns its server seed, which nobody may be told before the round is over.
 */
export function stackRound(game: Game, ask: unknown, table = "scrap"): string {
	onlyLocal();
	const said = inDatabase(`stack a ${game} round`, STACK_ROUND, {
		ASK: JSON.stringify(ask),
		GAME: game,
		KEY: ROLE_USERS.user,
		TABLE: table,
	});
	const seed = SEED.exec(said)?.[1];
	if (!seed) {
		throw new Error(`no seed: ${said}`);
	}
	return seed;
}

export interface Player {
	api: Api;
	/** What this game took from the wallet and paid since the start, in order. */
	deltas: () => Promise<number[]>;
	id: string;
	main: Locator;
	name: string;
	page: Page;
	/** A click at the desk, a tap on the phone. */
	press: (on: Locator) => Promise<void>;
	/** Every answer and live message this page got so far. */
	told: () => Promise<string[]>;
}

/** Collects what the server tells a page, its live stream included. */
async function listen(
	context: BrowserContext,
	page: Page
): Promise<Player["told"]> {
	const told: Promise<string>[] = [];
	page.on("response", (response) => {
		const type = response.headers()["content-type"] ?? "";
		if (TEXT_TYPES.some((text) => type.includes(text))) {
			// A page that is left takes its last answers with it.
			told.push(response.text().catch(() => ""));
		}
	});
	const cdp = await context.newCDPSession(page);
	await cdp.send("Network.enable");
	cdp.on("Network.eventSourceMessageReceived", ({ data }) => {
		told.push(Promise.resolve(data));
	});
	return () => Promise.all(told);
}

/**
 * One account with `coins` on a browser of its own. `key` is a demo account
 * without a session of its own, so it cannot meet the tests of the others.
 */
export async function enter(
	browser: Browser,
	game: Game,
	{
		coins = 100,
		key,
		role = "user",
		touch,
	}: { coins?: number; key?: string; role?: SessionRole; touch: boolean }
): Promise<Player> {
	inDatabase("give Lucky Coins", GIVE_COINS, {
		COINS: String(coins),
		KEY: key ?? ROLE_USERS[role],
	});
	const { api, context, page } = await openSession(browser, role, { touch });
	if (key) {
		await signIn(context, key);
	}
	await page.setViewportSize(touch ? PHONE : DESK);
	const told = await listen(context, page);
	const { user } = await me(api);
	const ledger = async () => {
		const { body } = await api.get<{ items: LedgerItem[] }>(
			"/api/commerce/ledger?currency=luckycoins&limit=50"
		);
		return body.items.filter(({ reason }) =>
			reason.startsWith(`casino.${game}.`)
		);
	};
	const before = new Set((await ledger()).map(({ id }) => id));
	return {
		api,
		deltas: async () =>
			(await ledger())
				.filter(({ id }) => !before.has(id))
				.map(({ delta }) => delta)
				.reverse(),
		id: user.id,
		main: page.getByRole("main").first(),
		name: user.name,
		page,
		press: (on) =>
			touch ? on.tap({ timeout: 5000 }) : on.click({ timeout: 5000 }),
		told,
	};
}

/** Two accounts at the Scrap table of a game: at a desk, and on a phone. */
export async function twoPlayers(
	browser: Browser,
	game: Game
): Promise<[desk: Player, phone: Player]> {
	onlyLocal();
	const desk = await enter(browser, game, { touch: false });
	const phone = await enter(browser, game, { role: "user2", touch: true });
	expect(desk.id).not.toBe(phone.id);
	for (const { page } of [desk, phone]) {
		expect((await page.goto(`/arcade/${game}`))?.status()).toBe(200);
	}
	return [desk, phone];
}

/** Presses until `opens` shows: a press before the page listens is lost. */
export async function pressFor(
	{ press }: Player,
	button: Locator,
	opens: Locator
): Promise<void> {
	await expect(button).toBeVisible(SLOW);
	await expect(async () => {
		if (!(await opens.isVisible())) {
			await press(button);
		}
		await expect(opens).toBeVisible({ timeout: 4000 });
	}).toPass({ timeout: 20_000 });
}

/** The buttons of a player who has the turn. */
export const turnOf = ({ main }: Player): Locator =>
	main.getByRole("region", { name: /^Your (bet|raise|turn)$/ });

/** Makes a move. The button is gone once the server has it. */
export async function play(
	player: Player,
	move: RegExp,
	buttons = turnOf(player)
): Promise<void> {
	const button = buttons.getByRole("button", { name: move });
	await expect(button).toBeVisible(SLOW);
	await expect(async () => {
		if (await button.isVisible()) {
			await player.press(button);
		}
		await expect(button).toBeHidden({ timeout: 4000 });
	}).toPass({ timeout: 20_000 });
}

/** The names of the open cards in a row, such as "King of clubs". */
export const cardsIn = (row: Locator): Promise<string[]> =>
	row.locator(".sr-only").allTextContents();

/** A card as an answer has it, in a page's own data too: "Kc" or \"Kc\". */
export const inAnswer = (card: string) => new RegExp(`"${card}\\\\?"`);

/**
 * None of `secrets` came to this player: not to the page, and not in what the
 * game's API says when it is asked directly.
 */
export async function expectUntold(
	{ api, name, told }: Player,
	secrets: readonly (RegExp | string)[],
	paths: readonly string[]
): Promise<void> {
	const texts = await told();
	expect(texts.length).toBeGreaterThan(0);
	const answers = await Promise.all(paths.map((path) => api.get(path)));
	texts.push(...answers.map(({ body }) => JSON.stringify(body)));
	for (const secret of secrets) {
		const found = texts.filter((text) =>
			typeof secret === "string" ? text.includes(secret) : secret.test(text)
		);
		expect(found.length, `${name} was told ${secret}`).toBe(0);
	}
}

/** Reloads the page and waits until it shows what it did before. */
export async function reloadSame<T>(
	{ page }: Player,
	seen: () => Promise<T>
): Promise<void> {
	const before = await seen();
	await page.reload();
	await expect.poll(seen, SLOW).toEqual(before);
}

/** The page fits its width: nothing hangs out to the side of a phone. */
export async function expectFits({ page }: Player): Promise<void> {
	const over = await page.evaluate(() => {
		const { clientWidth, scrollWidth } = document.documentElement;
		return scrollWidth - clientWidth;
	});
	expect(over).toBeLessThanOrEqual(0);
}

/** A picture of each page, only in the run that proves it (e2e-one.yml). */
export async function shoot(
	players: readonly Player[],
	name: string,
	info: TestInfo = test.info()
): Promise<void> {
	if (!SHOTS) {
		return;
	}
	await Promise.all(
		players.map(async ({ page }) => {
			const width = page.viewportSize()?.width;
			await page.screenshot({
				animations: "disabled",
				path: info.outputPath(`848-${name}-${width}.png`),
			});
		})
	);
}

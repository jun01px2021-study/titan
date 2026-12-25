// Two accounts at one coin table (#848), each in a browser of its own, one of
// them on a phone: they see each other, play a round, one reloads in the
// middle and one leaves. Both pages ask the server for the end of the round at
// the same moment, and every coin still moves exactly once. The rules and the
// refusals are in apps/server/src/routes/casino-*.routes.test.ts.
import type { BlackjackView } from "@hype/contracts/blackjack";
import type { PokerCards, PokerView } from "@hype/contracts/poker";
import type { RouletteView } from "@hype/contracts/roulette";
import { expect, test } from "@playwright/test";

import { SLOW } from "../social-proof/kit";
import {
	cardsIn,
	expectFits,
	expectUntold,
	type Game,
	inAnswer,
	type Player,
	play,
	pressFor,
	reloadSame,
	shoot,
	stackRound,
	turnOf,
	twoPlayers,
} from "./coin-tables";

/** The longest wait here: the bets of a round and the turn of who left. */
const ROUND = { timeout: 60_000 };

interface PastRound {
	coins: number;
	number: number;
	payout: number;
	players: number;
}

const apiOf = (game: Game) => `/api/casino/${game}`;
const readTable = async <T>({ api }: Player, game: Game): Promise<T> =>
	(await api.get<T>(`${apiOf(game)}?table=scrap`)).body;

/** What everybody can read about the round that was played last. */
async function lastRound({ api }: Player, game: Game) {
	const { body } = await api.get<{ items: PastRound[] }>(
		`${apiOf(game)}/history?table=scrap`
	);
	const [round] = body.items;
	return {
		coins: round?.coins,
		payout: round?.payout,
		players: round?.players,
	};
}

const total = (deltas: readonly number[]) =>
	deltas.reduce((sum, delta) => sum + delta, 0);

/* ---------------------------------- poker --------------------------------- */

const chairsOf = ({ main }: Player) =>
	main.getByRole("list", { name: "Chairs" });
const ownCards = ({ main }: Player) =>
	main.getByRole("list", { name: /^Your cards/ });

async function sitDown(player: Player, chair: number): Promise<void> {
	const { main, press } = player;
	const pay = main.getByRole("button", {
		name: /^Sit down with\s+100 lucky coins$/,
	});
	await pressFor(
		player,
		main.getByRole("button", { name: `Sit here, chair ${chair}` }),
		pay
	);
	await press(pay);
	await expect(
		main.getByRole("button", { exact: true, name: "Leave" })
	).toBeVisible(SLOW);
}

/** What a poker player has in front of them. */
const pokerSeen = (player: Player) => async () => {
	const { mine, round } = await readTable<PokerView>(player, "poker");
	return {
		board: await cardsIn(
			player.main.getByRole("list", { name: "Cards on the table" })
		),
		buttons: await turnOf(player).getByRole("button").allTextContents(),
		cards: await cardsIn(ownCards(player)),
		hand: round.number,
		mine,
		seats: round.seats.map(({ hand, stack, user }) => ({
			coins: hand?.coins,
			id: user?.id,
			stack,
		})),
		step: round.step,
	};
};

test("Poker: two accounts play a hand to the showdown and one leaves the next (#848)", async ({
	browser,
}) => {
	test.setTimeout(240_000);
	const players = await twoPlayers(browser, "poker");
	const [desk, phone] = players;
	const view = () => readTable<PokerView>(desk, "poker");
	expect((await view()).round.seats).toEqual([]);
	// The first hand is left of the button, the second one has the button.
	const seed = stackRound("poker", {
		board: "2h 7d 9s Jh 3s",
		seats: ["Kc Kd", "Ac Ad"],
	});

	await sitDown(desk, 1);
	await sitDown(phone, 4);
	await expect.poll(async () => (await view()).round.playing, SLOW).toBe(true);
	const { round } = await view();
	const [aces, kings] = round.turn === 0 ? [desk, phone] : [phone, desk];
	const cardsOf = async ({ api }: Player) =>
		(await api.get<PokerCards>("/api/casino/poker/cards?table=scrap")).body
			.cards;

	await test.step("each sees the other, and only their own cards", async () => {
		expect(await cardsOf(aces)).toEqual(["Ac", "Ad"]);
		expect(await cardsOf(kings)).toEqual(["Kc", "Kd"]);
		for (const [player, other, own] of [
			[aces, kings, ["Ace of clubs", "Ace of diamonds"]],
			[kings, aces, ["King of clubs", "King of diamonds"]],
		] as const) {
			await expect(chairsOf(player)).toContainText(other.name, SLOW);
			await expect(
				chairsOf(player).getByText(`${other.name} has two closed cards`)
			).toBeAttached(SLOW);
			await expect.poll(() => cardsIn(ownCards(player)), SLOW).toEqual(own);
		}
		await expectFits(phone);
		await shoot(players, "poker-dealt");
	});

	/** Neither page nor answer has a card of the other, or the deck. */
	const expectSecret = async () => {
		const paths = [
			"?table=scrap",
			"/cards?table=scrap",
			"/history?table=scrap",
			"/mine",
			`/verify?hash=${round.hash}`,
			`/verify/mine?hash=${round.hash}`,
		].map((path) => `${apiOf("poker")}${path}`);
		const aceCards = [inAnswer("Ac"), inAnswer("Ad"), "Ace of clubs"];
		const kingCards = [inAnswer("Kc"), inAnswer("Kd"), "King of clubs"];
		// What this looks for is what an answer looks like.
		const own = await aces.told();
		expect(own.some((text) => inAnswer("Ac").test(text))).toBe(true);
		await expectUntold(aces, [...kingCards, seed], paths);
		await expectUntold(kings, [...aceCards, seed], paths);
	};

	await test.step("a raise, a call, and a reload in the middle", async () => {
		await pressFor(
			aces,
			turnOf(aces).getByRole("button", { name: /^Raise/ }),
			aces.main.getByRole("region", { name: "Your raise" })
		);
		await play(aces, /^Raise to\s+4 lucky coins$/);
		await play(kings, /^Call/);
		await expect(
			turnOf(kings).getByRole("button", { name: /^Check/ })
		).toBeVisible(SLOW);
		await expectSecret();
		const seen = pokerSeen(kings);
		expect(await seen()).toMatchObject({
			board: ["2 of hearts", "7 of diamonds", "9 of spades"],
			cards: ["King of clubs", "King of diamonds"],
		});
		await reloadSame(kings, seen);
	});

	await test.step("the last cards and the showdown", async () => {
		await play(kings, /^Check/);
		await play(aces, /^Check/);
		await play(kings, /^Check/);
		await play(aces, /^Check/);
		await play(kings, /^Check/);
		await expectSecret();
		await play(aces, /^Check/);
		await Promise.all(
			players.map(({ main }) =>
				expect(main.getByRole("list", { name: "Winners" })).toContainText(
					`${aces.name} wins`,
					SLOW
				)
			)
		);
		// Now the cards lie open for both.
		await expect(
			chairsOf(kings).getByRole("list", { name: `Cards of ${aces.name}` })
		).toBeVisible();
		await expect(
			chairsOf(aces).getByRole("list", { name: `Cards of ${kings.name}` })
		).toBeVisible();
		await shoot(players, "poker-showdown");
	});

	const coinsOf = (table: PokerView, { id }: Player) => {
		const seat = table.round.seats.find(({ user }) => user?.id === id);
		return (seat?.stack ?? 0) + (seat?.hand?.coins ?? 0);
	};
	await test.step("the pot went to the winner, once", async () => {
		const table = await view();
		expect(table.last?.number).toBe(round.number);
		expect([coinsOf(table, aces), coinsOf(table, kings)]).toEqual([104, 96]);
		expect(await lastRound(desk, "poker")).toMatchObject({
			coins: 8,
			players: 2,
		});
		expect(await aces.deltas()).toEqual([-100]);
		expect(await kings.deltas()).toEqual([-100]);
	});

	await test.step("one leaves in the middle of the next hand", async () => {
		await expect
			.poll(async () => {
				const { round: next } = await view();
				return next.playing && next.number > round.number;
			}, SLOW)
			.toBe(true);
		// The button moved on, so the kings act first and the aces wait.
		const { main, press } = aces;
		const question = aces.page
			.getByRole("alertdialog")
			.or(aces.page.getByRole("dialog"))
			.filter({ hasText: "Leave during the hand?" });
		await expect(turnOf(kings)).toBeVisible(SLOW);
		await pressFor(
			aces,
			main.getByRole("button", { exact: true, name: "Leave" }),
			question
		);
		await shoot(players, "poker-leave");
		await press(question.getByRole("button", { name: "Leave the table" }));
		await expect(main.getByText("Pick a free chair to sit down.")).toBeVisible(
			SLOW
		);
		await expect(
			kings.main.getByRole("list", { name: "Winners" })
		).toContainText(`${kings.name} wins`, SLOW);
		await expect(chairsOf(kings)).not.toContainText(aces.name);
		// The big blind of 2 stays in the pot, the rest comes back.
		expect(await aces.deltas()).toEqual([-100, 102]);
	});

	await test.step("every coin is back in a wallet", async () => {
		const { main } = kings;
		await pressFor(
			kings,
			main.getByRole("button", { exact: true, name: "Leave" }),
			main.getByText("Pick a free chair to sit down.")
		);
		expect((await view()).round.seats).toEqual([]);
		expect(await kings.deltas()).toEqual([-100, 98]);
		expect(await aces.deltas()).toEqual([-100, 102]);
		await shoot(players, "poker-over");
	});
});

/* -------------------------------- blackjack ------------------------------- */

const others = ({ main }: Player) =>
	main.getByRole("list", { name: "Players at the table" });

/** Puts one chip on the slip and pays it. */
async function bet(player: Player, coins: number): Promise<void> {
	const { main } = player;
	const pay = main.getByRole("button", { exact: true, name: "Place bet" });
	await pressFor(
		player,
		main.getByRole("button", { exact: true, name: `Add ${coins} lucky coins` }),
		pay
	);
	await pressFor(player, pay, main.getByText(/^Your bet is/));
}

/** What a blackjack player has in front of them. */
const blackjackSeen = (player: Player) => async () => {
	const { mine, round } = await readTable<BlackjackView>(player, "blackjack");
	return {
		buttons: await turnOf(player).getByRole("button").allTextContents(),
		dealer: await cardsIn(
			player.main.getByRole("list", { name: "Cards of the dealer" })
		),
		hand: await cardsIn(player.main.getByRole("list", { name: /^Your hand/ })),
		mine,
		round: round.number,
		seats: round.seats,
		step: round.step,
	};
};

test("Blackjack: two accounts play one round and one leaves the next (#848)", async ({
	browser,
}) => {
	test.setTimeout(300_000);
	const players = await twoPlayers(browser, "blackjack");
	const [desk, phone] = players;
	const view = () => readTable<BlackjackView>(desk, "blackjack");
	expect((await view()).round.seats).toEqual([]);

	/** Both bet, the desk first: seats are dealt to in that order. */
	const bothBet = async () => {
		await bet(desk, 10);
		await expect(others(phone)).toContainText(desk.name, SLOW);
		await bet(phone, 5);
		await expect(others(desk)).toContainText(phone.name, SLOW);
		await expect(others(desk)).toContainText("5 lucky coins");
	};

	const seed = stackRound("blackjack", {
		dealer: "9s 9c",
		draws: "Th",
		seats: ["6h 5h", "Kd 7d"],
	});
	await bothBet();
	const { round } = await view();

	await test.step("nobody is told the hidden card, and a reload changes nothing", async () => {
		await expect(turnOf(desk)).toBeVisible(ROUND);
		await expect(phone.main.getByText(`${desk.name} plays`)).toBeVisible(SLOW);
		const seen = blackjackSeen(desk);
		expect(await seen()).toMatchObject({
			dealer: ["9 of spades", "Hidden card"],
			hand: ["6 of hearts", "5 of hearts"],
		});
		await reloadSame(desk, seen);
		await expectFits(phone);
		await shoot(players, "blackjack-turn");
		const paths = [
			"?table=scrap",
			"/history?table=scrap",
			"/mine",
			`/verify?hash=${round.hash}`,
		].map((path) => `${apiOf("blackjack")}${path}`);
		const secrets = [inAnswer("9c"), inAnswer("Th"), "9 of clubs", seed];
		await expectUntold(desk, secrets, paths);
		await expectUntold(phone, secrets, paths);
	});

	await test.step("both play, the dealer pays one of them", async () => {
		await play(desk, /^Hit/);
		await expect(
			phone.main.getByRole("list", { name: `Hand of ${desk.name}, 21` })
		).toBeVisible(SLOW);
		await play(phone, /^Stand/);
		await expect(desk.main.getByText(/^Your cards paid/)).toContainText(
			"20 lucky coins",
			SLOW
		);
		await expect(phone.main.getByText("No win this round.")).toBeVisible(SLOW);
		await shoot(players, "blackjack-over");
		expect(await desk.deltas()).toEqual([-10, 20]);
		expect(await phone.deltas()).toEqual([-5]);
		expect(await lastRound(desk, "blackjack")).toEqual({
			coins: 15,
			payout: 20,
			players: 2,
		});
	});

	await test.step("one leaves on their turn and is still paid", async () => {
		await expect
			.poll(async () => (await view()).round.number, SLOW)
			.toBeGreaterThan(round.number);
		stackRound("blackjack", { dealer: "9s 9c", seats: ["Td 7h", "Kd Qd"] });
		await bothBet();
		await expect(turnOf(desk)).toBeVisible(ROUND);
		await play(desk, /^Stand/);
		await expect(turnOf(phone)).toBeVisible(SLOW);
		await phone.page.goto("/arcade");
		await expect(desk.main.getByText(`${phone.name} plays`)).toBeVisible();
		await shoot([desk], "blackjack-left");
		await expect(desk.main.getByText("No win this round.")).toBeVisible(ROUND);
		expect(await lastRound(desk, "blackjack")).toEqual({
			coins: 15,
			payout: 10,
			players: 2,
		});
		await phone.page.goto("/arcade/blackjack");
		await expect(phone.main.getByText(/^Your cards paid/)).toContainText(
			"10 lucky coins",
			SLOW
		);
	});

	await test.step("every coin moved once", async () => {
		expect(await desk.deltas()).toEqual([-10, 20, -10]);
		expect(await phone.deltas()).toEqual([-5, -5, 10]);
		expect(total([...(await desk.deltas()), ...(await phone.deltas())])).toBe(
			0
		);
	});
});

/* -------------------------------- roulette -------------------------------- */

/** One chip of 5, the one that is picked at first, on a spot of the board. */
async function betOn(player: Player, spot: string): Promise<void> {
	const { main } = player;
	const pay = main.getByRole("button", { exact: true, name: "Place bets" });
	await pressFor(player, main.locator(`[data-spot="${spot}"]`), pay);
	await pressFor(player, pay, main.getByText(/on the board$/));
}

const bettor = ({ main }: Player, { name }: Player) =>
	main.getByRole("listitem").filter({ hasText: name });

test("Roulette: two accounts bet on one spin and one leaves before it (#848)", async ({
	browser,
}) => {
	test.setTimeout(240_000);
	const players = await twoPlayers(browser, "roulette");
	const [desk, phone] = players;
	const view = () => readTable<RouletteView>(desk, "roulette");
	expect((await view()).round.players).toEqual([]);
	const seed = stackRound("roulette", 17);

	await betOn(desk, "straight-17");
	await betOn(phone, "red");
	await test.step("each sees the bet of the other", async () => {
		await expect(bettor(desk, phone)).toContainText("5 lucky coins", SLOW);
		await expect(bettor(phone, desk)).toContainText("5 lucky coins", SLOW);
		await expectFits(phone);
		await shoot(players, "roulette-bets");
	});

	const { round } = await view();
	await test.step("nobody is told the number, and a reload changes nothing", async () => {
		expect(round).toMatchObject({ coins: 10 });
		await reloadSame(desk, async () => {
			const table = await view();
			return {
				bets: table.mine?.bets,
				board: await desk.main
					.locator('[data-spot="straight-17"]')
					.getAttribute("aria-label"),
				players: table.round.players.length,
				pocket: table.mine?.pocket,
				round: table.round.number,
				spinAt: table.round.spinAt,
				text: await desk.main.getByText(/on the board$/).allTextContents(),
			};
		});
		const { mine } = await view();
		expect(mine).toMatchObject({ coins: 5, payout: 0, pocket: null });
		const paths = [
			"?table=scrap",
			"/history?table=scrap",
			"/mine",
			`/verify?hash=${round.hash}`,
		].map((path) => `${apiOf("roulette")}${path}`);
		await expectUntold(desk, [seed], paths);
		await expectUntold(phone, [seed], paths);
	});

	await test.step("one leaves, the wheel turns, the other is paid", async () => {
		await phone.page.goto("/arcade");
		await expect(desk.main.getByText(/^Your bets paid/)).toContainText(
			"180 lucky coins",
			ROUND
		);
		await shoot([desk], "roulette-over");
		expect((await view()).last[0]).toEqual({
			number: round.number,
			pocket: 17,
		});
		expect(await lastRound(desk, "roulette")).toEqual({
			coins: 10,
			payout: 180,
			players: 2,
		});
		await phone.page.goto("/arcade/roulette");
		await expect(phone.main.getByText("No win on your last bets.")).toBeVisible(
			SLOW
		);
		await shoot([phone], "roulette-back");
		expect(await desk.deltas()).toEqual([-5, 180]);
		expect(await phone.deltas()).toEqual([-5]);
	});
});

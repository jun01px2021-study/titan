// The coin tables with every chair taken (#848), at the table with the highest
// stakes: three pots at poker, split and doubled hands at blackjack, and a
// roulette board full of chips. Two players look at it, at a desk and on a
// phone, in both themes: every name, card and amount can be read, the buttons
// are in reach, and the coins shown are the coins in the wallets.
import type { BlackjackMove, BlackjackView } from "@hype/contracts/blackjack";
import type { PokerView } from "@hype/contracts/poker";
import type { PokerPlay } from "@hype/contracts/poker-rules";
import type { RouletteView } from "@hype/contracts/roulette";
import {
	ROULETTE_SPOTS,
	type RouletteStake,
	roulettePayout,
	rouletteTotal,
} from "@hype/contracts/roulette-rules";
import { expect, type Locator, test } from "@playwright/test";

import { SLOW } from "../social-proof/kit";
import {
	expectFits,
	type Player,
	play,
	pressFor,
	stackRound,
	turnOf,
} from "./coin-tables";
import {
	crowdedIn,
	expectInReach,
	expectNoFloats,
	look,
	seatsFor,
	send,
	TABLE,
	total,
	viewOf,
} from "./coin-tables-full";

const ROUND = { timeout: 60_000 };
const count = (coins: number) => coins.toLocaleString("en-US");
const coinWords = (coins: number) =>
	new RegExp(`${count(coins)}\\s+lucky coins`);

/** Both pages can be read: nothing hangs out, is cut off or is covered. */
async function expectClear(
	players: readonly Player[],
	boxes: (player: Player) => Locator
): Promise<void> {
	for (const player of players) {
		await expectFits(player);
		await expectNoFloats(player);
		expect
			.soft(await crowdedIn(boxes(player)), `the page of ${player.name}`)
			.toEqual([]);
	}
}

/* ---------------------------------- poker --------------------------------- */

const chairOf = ({ main }: Player, { name }: Player) =>
	main.locator(".poker-chair").filter({ hasText: name });

test("Poker: a full table with three pots (#848)", async ({ browser }) => {
	test.setTimeout(300_000);
	const people = ["u11", "u12", "u08", "u13", "u14", "u19"] as const;
	const [desk, phone, small, short, aces, folds] = await seatsFor(
		browser,
		"poker",
		people,
		6000
	);
	const pages = [desk, phone];
	const seats = [desk, small, phone, short, aces, folds];
	const view = () => viewOf<PokerView>(desk, "poker");
	stackRound(
		"poker",
		{
			board: "7d 7h 3s 3c 2s",
			// From the left of the button: chairs 2 to 6, then the first one.
			seats: ["5h 6h", "3d Qd", "7c Kc", "Ac Ad", "9c Td", "Kd Ks"],
		},
		TABLE
	);
	for (const [place, coins] of [5000, 5000, 2000, 1000, 5000, 1500].entries()) {
		await send(seats[place] as Player, "poker", "/sit", { coins, place });
	}

	const turnAt = (place: number) =>
		expect.poll(async () => (await view()).round.turn, SLOW).toBe(place);
	/** A player without a page makes a move. */
	const move = async (place: number, next: PokerPlay, to?: number) => {
		await turnAt(place);
		const { round } = await view();
		await send(seats[place] as Player, "poker", "/moves", {
			move: next,
			round: round.number,
			step: round.step,
			to,
		});
	};
	const boxes = ({ main }: Player) =>
		main.locator(".poker-chair, .poker-pill, .poker-board");
	/** The coins at the chairs of both pages are those of the server. */
	const expectStacks = async () => {
		const { round } = await view();
		for (const page of pages) {
			for (const [place, player] of seats.entries()) {
				const seat = round.seats.find((one) => one.place === place);
				await expect(chairOf(page, player)).toContainText(
					coinWords(seat?.stack ?? 0),
					SLOW
				);
			}
		}
	};

	await test.step("one is all in and one folds before the flop", async () => {
		await move(3, "raise", 1000);
		await move(4, "call");
		await move(5, "fold");
		await expect(turnOf(desk)).toBeVisible(SLOW);
		await expect(chairOf(phone, desk)).toHaveAttribute("aria-current", "true");
		await expectStacks();
		await expectClear(pages, boxes);
		await expectInReach(turnOf(desk).getByRole("button"));
		await look(pages, "poker-1-all-in");
		await play(desk, /^Call/);
		await move(1, "fold");
		await play(phone, /^Call/);
	});

	await test.step("the phone goes all in on the flop", async () => {
		await expect(
			turnOf(phone).getByRole("button", { name: /^Check/ })
		).toBeVisible(SLOW);
		await pressFor(
			phone,
			turnOf(phone).getByRole("button", { exact: true, name: "Bet" }),
			phone.main.getByRole("region", { name: "Your bet" })
		);
		await pressFor(
			phone,
			turnOf(phone).getByRole("button", { exact: true, name: "All in" }),
			turnOf(phone).getByRole("button", { name: /^All in\s+1,000/ })
		);
		await expectClear(pages, boxes);
		await expectInReach(turnOf(phone).getByRole("button"));
		await look(pages, "poker-2-raise");
		await play(phone, /^All in\s+1,000/);
		await move(4, "call");
		await play(desk, /^Call/);
	});

	await test.step("the main pot and two side pots", async () => {
		await move(4, "raise", 500);
		await play(desk, /^Call/);
		await move(4, "raise", 2500);
		await expect(turnOf(desk)).toBeVisible(SLOW);
		for (const { main } of pages) {
			const pots = main.locator(".poker-pill").filter({ hasText: "Main" });
			for (const coins of [10_525, 4025, 3000, 1000]) {
				await expect(pots).toContainText(coinWords(coins), SLOW);
			}
		}
		await expectStacks();
		await expectClear(pages, boxes);
		await expectInReach(turnOf(desk).getByRole("button"));
		await look(pages, "poker-3-pots");
	});

	await test.step("each pot goes to its winner", async () => {
		// Nobody is dealt in again, so the result stays on the table.
		for (const player of [small, short, aces, folds]) {
			await send(player, "poker", "/sit-out", { out: true });
		}
		await play(desk, /^All in/);
		for (const { main } of pages) {
			const winners = main.getByRole("list", { name: "Winners" });
			for (const [player, coins] of [
				[short, 4025],
				[phone, 3000],
				[aces, 6000],
			] as const) {
				await expect(
					winners.getByRole("listitem").filter({ hasText: player.name })
				).toContainText(coinWords(coins), SLOW);
			}
		}
		await expectStacks();
		const { last } = await view();
		expect(last?.seats.map(({ hand }) => hand?.payout)).toEqual([
			0, 0, 3000, 4025, 6000, 0,
		]);
		await look(pages, "poker-4-over");
		await expectClear(pages, boxes);
	});

	await test.step("every coin is back in a wallet", async () => {
		for (const player of seats) {
			await send(player, "poker", "/leave", {});
		}
		const won: number[] = [];
		for (const player of seats) {
			won.push(total(await player.deltas()));
		}
		expect(won).toEqual([-5000, -25, 1000, 3025, 1000, 0]);
	});
});

/* -------------------------------- blackjack ------------------------------- */

const hits = (cards: number): BlackjackMove[] =>
	Array.from({ length: cards }, () => "hit");

test("Blackjack: seven players, split hands and insurance (#848)", async ({
	browser,
}) => {
	test.setTimeout(300_000);
	const people = ["u17", "u18", "u15", "u16", "u20", "u21", "u22"] as const;
	const everybody = await seatsFor(browser, "blackjack", people, 20_000);
	const [desk, phone, push, natural, draws, bust, double] = everybody;
	const pages = [desk, phone];
	const others = [push, natural, draws, bust, double];
	const seats = [push, natural, desk, draws, phone, bust, double];
	const view = (player = desk) => viewOf<BlackjackView>(player, "blackjack");
	stackRound(
		"blackjack",
		{
			dealer: "As 6d",
			draws: "3d Ks Td 2d 3h 2s 4c Ah 3s 6d 2c 9c 3d 2h 4s 5d Kh 9d",
			seats: ["Kd 7c", "Ac Kc", "8h 8s", "2h 3c", "5h 5s", "Td 6h", "5c 6c"],
		},
		TABLE
	);
	const { round: first } = await view();
	const move = async (player: Player, next: BlackjackMove) => {
		const { round } = await view();
		await send(player, "blackjack", "/moves", {
			move: next,
			round: round.number,
			step: round.step,
		});
	};
	const turnAt = (position: number) =>
		expect
			.poll(async () => (await view()).round.turn?.position, SLOW)
			.toBe(position);
	/** The hands of the others, and the viewer's own. */
	const boxes = ({ main }: Player) =>
		main.locator(
			'[aria-label="Players at the table"] > li, div:has(> h2):has(> .flex-wrap)'
		);
	const own = ({ main }: Player) =>
		main.getByRole("heading", { name: /^Your hands?$/ }).locator("..");
	const button = (player: Player, name: RegExp) =>
		turnOf(player).getByRole("button", { name });

	await test.step("seven bets", async () => {
		for (const player of seats) {
			await send(player, "blackjack", "/bets", {
				coins: pages.includes(player) ? 2500 : 5000,
				round: first.number,
			});
		}
		for (const { main } of pages) {
			await expect(main.getByText("7 of 7 seats taken.")).toBeVisible(SLOW);
		}
		await look(pages, "blackjack-1-bets", ["view"]);
	});

	await test.step("everybody is asked about insurance", async () => {
		const asked = ({ main }: Player) =>
			main.getByRole("region", { name: "Insurance" });
		await expect(asked(desk)).toBeVisible(ROUND);
		await expect(asked(phone)).toBeVisible(SLOW);
		await look(pages, "blackjack-2-insurance", ["view"]);
		await pressFor(
			desk,
			asked(desk).getByRole("button", { name: /^Insure for\s+1,250/ }),
			desk.main.getByText("Waiting for the other players.")
		);
		for (const player of others) {
			await move(player, "no-insurance");
		}
		await play(phone, /^No thanks/, asked(phone));
	});

	await test.step("the desk splits and doubles", async () => {
		await turnAt(0);
		await move(push, "stand");
		await turnAt(2);
		await play(desk, /^Split/);
		await pressFor(
			desk,
			button(desk, /^Double/),
			own(desk).getByText("doubled", { exact: true })
		);
		await expect(
			phone.main.getByRole("list", { name: `Hand of ${desk.name}, 2 of 2, 18` })
		).toBeVisible(SLOW);
		await expect(own(desk)).toContainText(/Insurance\s+1,250/);
		await expectClear(pages, boxes);
		await expectInReach(button(desk, /./));
		await look(pages, "blackjack-3-desk");
		await play(desk, /^Stand/);
	});

	await test.step("the phone splits, doubles and draws", async () => {
		for (const next of [...hits(6), "stand"] as const) {
			await turnAt(3);
			await move(draws, next);
		}
		await turnAt(4);
		await play(phone, /^Split/);
		await pressFor(
			phone,
			button(phone, /^Double/),
			own(phone).getByText("doubled", { exact: true })
		);
		for (const worth of [10, 12, 16]) {
			await pressFor(
				phone,
				button(phone, /^Hit/),
				phone.main.getByRole("list", {
					exact: true,
					name: `Your hand, 2 of 2, ${worth}`,
				})
			);
		}
		await expect(
			desk.main.getByRole("list", {
				name: `Hand of ${phone.name}, 2 of 2, 16`,
			})
		).toBeVisible(SLOW);
		await expectClear(pages, boxes);
		await expectInReach(button(phone, /./));
		await look(pages, "blackjack-4-phone");
		await play(phone, /^Hit/);
	});

	await test.step("every hand is paid", async () => {
		await turnAt(5);
		await move(bust, "hit");
		await turnAt(6);
		await move(double, "double");
		for (const { main } of pages) {
			await expect(main.getByText(/^Your cards paid/)).toContainText(
				coinWords(15_000),
				SLOW
			);
		}
		// The result is there for six seconds.
		await look(pages, "blackjack-5-over", ["page"]);
		await expectClear(pages, boxes);
		const { last } = await view();
		expect(last?.seats.map(({ coins, payout }) => [coins, payout])).toEqual([
			[5000, 5000],
			[5000, 12_500],
			[8750, 15_000],
			[5000, 10_000],
			[7500, 15_000],
			[5000, 0],
			[10_000, 20_000],
		]);
	});

	await test.step("the wallets say the same", async () => {
		expect(await desk.deltas()).toEqual([-2500, -1250, -2500, -2500, 15_000]);
		expect(await phone.deltas()).toEqual([-2500, -2500, -2500, 15_000]);
		const won: number[] = [];
		for (const player of others) {
			won.push(total(await player.deltas()));
		}
		expect(won).toEqual([0, 7500, 5000, -5000, 10_000]);
	});
});

/* -------------------------------- roulette -------------------------------- */

/** A chip on every spot that touches the middle of the board. */
const manyBets = (amounts: readonly number[]): RouletteStake[] =>
	ROULETTE_SPOTS.filter(({ numbers }) =>
		numbers.some((n) => n >= 14 && n <= 22)
	).map(({ id }, at) => ({
		coins: amounts[at % amounts.length] ?? 100,
		spot: id,
	}));

const paidAt = (pocket: number, bets: readonly RouletteStake[]) =>
	total(bets.map(({ coins, spot }) => roulettePayout(spot, coins, pocket)));

test("Roulette: five players and a board full of chips (#848)", async ({
	browser,
}) => {
	test.setTimeout(300_000);
	const people = ["u23", "u24", "u25", "u26", "u27"] as const;
	const everybody = await seatsFor(browser, "roulette", people, 60_000);
	const [desk, phone] = everybody;
	const pages = [desk, phone];
	const boards: RouletteStake[][] = [
		manyBets([100, 2500, 500, 100, 1200, 300, 800]),
		manyBets([700, 100, 2500, 400, 100, 1500, 200]),
		[
			{ coins: 5000, spot: "straight-17" },
			{ coins: 2500, spot: "split-17-18" },
		],
		[
			{ coins: 5000, spot: "straight-20" },
			{ coins: 100, spot: "corner-17" },
		],
		[{ coins: 100, spot: "split-17-20" }],
	];
	const view = (player = desk) => viewOf<RouletteView>(player, "roulette");
	const board = ({ main }: Player) =>
		main.getByRole("group", { name: "Betting board" });
	stackRound("roulette", 17, TABLE);
	const { round } = await view();
	for (const [at, player] of everybody.entries()) {
		await send(player, "roulette", "/bets", {
			bets: boards[at],
			round: round.number,
		});
	}

	await test.step("everybody sees who bet how much", async () => {
		for (const { main } of pages) {
			for (const [at, { name }] of everybody.entries()) {
				await expect(
					main.getByRole("listitem").filter({ hasText: name })
				).toContainText(coinWords(rouletteTotal(boards[at] ?? [])), SLOW);
			}
		}
		await look(pages, "roulette-1-board");
	});

	await test.step("every chip can be read", async () => {
		for (const player of pages) {
			const { main } = player;
			await pressFor(
				player,
				main.getByRole("button", { name: "Between numbers" }),
				main.locator('[data-spot="split-1-2"]')
			);
			await pressFor(
				player,
				main.locator('[data-spot="straight-17"]'),
				main.getByRole("button", { exact: true, name: "Place bets" })
			);
			await expectInReach(
				main.getByRole("button", { exact: true, name: "Place bets" })
			);
		}
		await expectClear(pages, board);
		await look(pages, "roulette-2-between");
	});

	await test.step("one more chip is paid, then the wheel turns", async () => {
		await pressFor(
			desk,
			desk.main.getByRole("button", { exact: true, name: "Place bets" }),
			desk.main.getByText(/on the board$/)
		);
		await expect(desk.main.getByText(/on the board$/)).toContainText(
			coinWords(44_500)
		);
		const [mine = [], theirs = []] = boards;
		const paid = [paidAt(17, mine) + 500 * 36, paidAt(17, theirs)];
		for (const [at, { main }] of pages.entries()) {
			await expect(main.getByText(/^Your bets paid/)).toContainText(
				coinWords(paid[at] ?? 0),
				ROUND
			);
		}
		await look(pages, "roulette-3-over");
		expect(await desk.deltas()).toEqual([-44_000, -500, paid[0]]);
		expect(await phone.deltas()).toEqual([-44_000, paid[1]]);
	});

	await test.step("chips between numbers are always there", async () => {
		// The bets of a round that runs, on a page that was just opened.
		const { round: next } = await view();
		for (const [at, player] of pages.entries()) {
			await send(player, "roulette", "/bets", {
				bets: boards[at],
				round: next.number,
			});
			await player.page.reload();
			await expect(player.main.getByText(/on the board$/)).toBeVisible(SLOW);
		}
		await look(pages, "roulette-4-reload");
		for (const [at, player] of pages.entries()) {
			await expect(board(player).locator(".roulette-chip")).toHaveCount(
				boards[at]?.length ?? 0
			);
		}
		await expectClear(pages, board);
	});
});

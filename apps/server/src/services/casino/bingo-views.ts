// What the bingo pages show (#220): the draw, past draws, a player's own cards
// and the fairness check. The server knows the whole order from the start, so
// everything of an open draw goes through `openView`: it takes the numbers that
// are out at that moment, and a winner only once their number is.
import type {
	BingoPastRound,
	BingoPrize,
	BingoRound,
	BingoSeat,
	BingoVerification,
	BingoView,
} from "@hype/contracts/bingo";
import {
	BINGO_BALL_MS,
	bingoBallsOut,
	bingoPot,
} from "@hype/contracts/bingo-rules";
import type { CursorPage } from "@hype/contracts/pagination";
import {
	CasinoTableRoundModel,
	CasinoTableSeatModel,
	mongoose,
} from "@hype/db";

import {
	BINGO,
	type BingoRoundRow,
	type BingoSeatRow,
	sharedBingo,
} from "./bingo";
import { bingoOutcome, currentBingoRound } from "./bingo-draw";
import { bingoCells, orderOf } from "./bingo-fair";
import {
	NUMBER_DESC,
	numberCursorFilter,
	numberCursorPage,
	userSummaries,
} from "./common";
import { tableHash } from "./table-fair";
import type { ObjectId } from "./types";

/** Winners named at a prize; the count has them all. */
const WINNERS_SHOWN = 5;

type Prize = "full" | "line";
type Users = Awaited<ReturnType<typeof userSummaries>>;

function prizeView(
	ball: number,
	coins: number,
	winners: readonly ObjectId[],
	users: Users
): BingoPrize {
	return {
		ball,
		coins,
		players: winners.slice(0, WINNERS_SHOWN).flatMap((id) => {
			const user = users.get(String(id));
			return user ? [user] : [];
		}),
		winners: winners.length,
	};
}

/* ------------------------------ the open draw ------------------------------ */

/** The draw that runs, with both prizes worked out ahead. Never sent as it is. */
interface OpenDraw {
	full: BingoPrize | null;
	line: BingoPrize | null;
	order: number[];
	row: BingoRoundRow;
}

async function openDraw(row: BingoRoundRow): Promise<OpenDraw> {
	if (row.phase !== "playing") {
		return { full: null, line: null, order: [], row };
	}
	const secret = await CasinoTableRoundModel.findById(row._id)
		.select("+result")
		.lean<BingoRoundRow>();
	const drawn = { _id: row._id, result: secret?.result ?? "" };
	const { result, seats } = await bingoOutcome(drawn);
	if (!result) {
		return { full: null, line: null, order: [], row };
	}
	const idsOf = (winners: readonly number[]) =>
		winners.flatMap((index) => seats[index]?.userId ?? []);
	const full = idsOf(result.fullWinners);
	const line = idsOf(result.lineWinners);
	const users = await userSummaries([
		...full.slice(0, WINNERS_SHOWN),
		...line.slice(0, WINNERS_SHOWN),
	]);
	const pot = bingoPot(row.coins, row.seatCount);
	return {
		full: prizeView(result.fullBall, pot.full, full, users),
		line: prizeView(result.lineBall, pot.line, line, users),
		order: orderOf(drawn.result),
		row,
	};
}

/** The open draw as it stands at `now`. */
function openView({ full, line, order, row }: OpenDraw, now: Date): BingoRound {
	const running = row.phase === "playing";
	const out = running ? bingoBallsOut(row.startsAt, now) : 0;
	const shown = (prize: BingoPrize | null) =>
		prize && prize.ball <= out ? prize : null;
	// Numbers stop at the first full card, a moment before the draw is closed.
	const balls = shown(full)?.ball ?? out;
	return {
		cards: row.drawn,
		drawn: order.slice(0, balls),
		full: shown(full),
		hash: row.hash,
		line: shown(line),
		nextAt: new Date(
			row.startsAt.getTime() + (running ? out * BINGO_BALL_MS : 0)
		).toISOString(),
		number: row.number,
		phase: running ? "draw" : "sale",
		players: row.seatCount,
		pot: bingoPot(row.coins, row.seatCount),
		publicSeed: row.publicSeed,
		startsAt: row.startsAt.toISOString(),
	};
}

/* ------------------------------- past draws ------------------------------- */

const wonOf = (seat: BingoSeatRow): Prize[] =>
	(["line", "full"] as const).filter((prize) =>
		seat.outcome?.split(",").includes(prize)
	);

const seatView = (seat: BingoSeatRow): BingoSeat => ({
	cards: (seat.bingo ?? []).map(({ cells, number }) => ({
		cells: [...cells],
		number,
	})),
	coins: seat.coins,
	id: String(seat._id),
	number: seat.number,
	payout: seat.payout,
	settledAt: seat.settledAt?.toISOString() ?? null,
	status: seat.status,
	won: wonOf(seat),
});

async function pastRounds(rows: BingoRoundRow[]): Promise<BingoPastRound[]> {
	const winners = await CasinoTableSeatModel.find({
		outcome: { $in: ["line", "full", "line,full"] },
		roundId: { $in: rows.map(({ _id }) => _id) },
	})
		.select("outcome roundId userId")
		.sort({ _id: 1 })
		.lean<BingoSeatRow[]>();
	const users = await userSummaries(winners.map(({ userId }) => userId));
	return rows.flatMap((row) => {
		const { bingo } = row;
		if (!bingo) {
			return [];
		}
		const idsOf = (prize: Prize) =>
			winners
				.filter((seat) => row._id.equals(seat.roundId))
				.filter((seat) => wonOf(seat).includes(prize))
				.map(({ userId }) => userId);
		return [
			{
				cards: row.drawn,
				drawn: orderOf(row.outcome ?? "").slice(0, bingo.fullBall),
				full: prizeView(bingo.fullBall, bingo.full, idsOf("full"), users),
				hash: row.hash,
				line: prizeView(bingo.lineBall, bingo.line, idsOf("line"), users),
				number: row.number,
				players: row.seatCount,
				pot: {
					full: bingo.full,
					house: bingo.house,
					line: bingo.line,
					total: bingo.full + bingo.line,
				},
				settledAt: (row.settledAt ?? row.createdAt).toISOString(),
			},
		];
	});
}

/* -------------------------------- the reads ------------------------------- */

/** The part of the page that is the same for everybody. */
const sharedView = () =>
	sharedBingo(async () => {
		const open = await currentBingoRound();
		const past = await CasinoTableRoundModel.find({
			game: BINGO,
			status: "settled",
		})
			.sort(NUMBER_DESC)
			.limit(1)
			.lean<BingoRoundRow[]>();
		const [draw, [last]] = await Promise.all([
			openDraw(open),
			pastRounds(past),
		]);
		return { draw, last: last ?? null, lastId: past[0]?._id };
	});

/** The draw as the page shows it, with the viewer's own cards. */
export async function getBingo(viewerId: string | null): Promise<BingoView> {
	const { draw, last, lastId } = await sharedView();
	const openId = draw.row._id;
	const seats = viewerId
		? await CasinoTableSeatModel.find({
				roundId: { $in: lastId ? [openId, lastId] : [openId] },
				userId: new mongoose.Types.ObjectId(viewerId),
			}).lean<BingoSeatRow[]>()
		: [];
	const seatIn = (id: ObjectId | undefined) => {
		const seat = seats.find((row) => id?.equals(row.roundId));
		return seat ? seatView(seat) : null;
	};
	const now = new Date();
	return {
		last,
		mine: seatIn(openId),
		mineLast: seatIn(lastId),
		now: now.toISOString(),
		round: openView(draw, now),
	};
}

/** Draws that are over, newest first. */
export async function getBingoHistory(
	cursor: string | undefined,
	limit: number
): Promise<CursorPage<BingoPastRound>> {
	const rows = await CasinoTableRoundModel.find({
		game: BINGO,
		status: "settled",
		...numberCursorFilter(cursor),
	})
		.sort(NUMBER_DESC)
		.limit(limit + 1)
		.lean<BingoRoundRow[]>();
	return numberCursorPage(rows, limit, pastRounds);
}

/** The draws a player had cards in, newest first. */
export async function getOwnBingo(
	userId: string,
	cursor: string | undefined,
	limit: number
): Promise<CursorPage<BingoSeat>> {
	const rows = await CasinoTableSeatModel.find({
		game: BINGO,
		userId: new mongoose.Types.ObjectId(userId),
		...numberCursorFilter(cursor),
	})
		.sort(NUMBER_DESC)
		.limit(limit + 1)
		.lean<BingoSeatRow[]>();
	return numberCursorPage(rows, limit, (page) => page.map(seatView));
}

/** The seeds of a draw that is over: its hash and its cards worked out again. */
export async function verifyBingo(
	hash: string
): Promise<BingoVerification | null> {
	const row = await CasinoTableRoundModel.findOne({
		game: BINGO,
		hash,
		status: "settled",
	})
		.select("+serverSeed +result")
		.lean<BingoRoundRow>();
	if (!(row?.serverSeed && row.result && row.bingo)) {
		return null;
	}
	const { number, publicSeed, result, serverSeed } = row;
	const computedHash = tableHash(serverSeed, publicSeed, number, result);
	const seats = await CasinoTableSeatModel.find({ roundId: row._id })
		.select("bingo")
		.lean<BingoSeatRow[]>();
	const cards = seats.flatMap((seat) => seat.bingo ?? []);
	return {
		cards: cards.length,
		cardsMatch: cards.every(
			(card) =>
				bingoCells(serverSeed, number, card.number).join() === card.cells.join()
		),
		computedHash,
		fullBall: row.bingo.fullBall,
		hash: row.hash,
		lineBall: row.bingo.lineBall,
		matches: computedHash === row.hash,
		number,
		order: orderOf(result),
		publicSeed,
		serverSeed,
		settledAt: (row.settledAt ?? row.createdAt).toISOString(),
	};
}

// Players at the Scrap table of crash (#155) with a chosen crash point, for the
// tests that need the database.
import { crashTimeOf } from "@hype/contracts/crash-rules";
import { CasinoTableRoundModel, LedgerEntryModel } from "@hype/db";

import { CRASH_GRACE_MS, ensureOpenRound, placeBet } from "./crash";
import { cashOut } from "./crash-cashout";
import { profileOf, type TestUser } from "./test-helpers";

export const OPEN = {
	game: "crash",
	status: "open",
	table: "scrap",
} as const;

/** A server that has been up since before every round of the tests. */
export const UP_LONG = new Date(0);

export const coinsOf = async (user: TestUser) =>
	(await profileOf(user.id))?.luckycoins;

/** Ledger rows of a player: reason and coins, oldest first. */
export const ledgerOf = async (user: TestUser) =>
	(
		await LedgerEntryModel.find({ userId: user.userId }).sort({ _id: 1 }).lean()
	).map((row) => [row.reason, row.delta]);

/** The open round, with a crash point set for the test. Before the first bet. */
export async function roundThatCrashesAt(crash: number): Promise<number> {
	const { number } = await ensureOpenRound("scrap");
	await CasinoTableRoundModel.updateOne(OPEN, {
		$set: { result: String(crash) },
	});
	return number;
}

/** Bet at the Scrap table, in its open round. */
export async function betOn(
	user: TestUser,
	coins: number,
	auto: number | null = null
) {
	const { number } = await ensureOpenRound("scrap");
	await placeBet(user.id, { auto, coins, round: number, table: "scrap" });
	return number;
}

/** When the open round takes off. */
export async function takeoffTime(): Promise<number> {
	const round = await CasinoTableRoundModel.findOne(OPEN).lean();
	if (!round?.startsAt) {
		throw new Error("No bet yet");
	}
	return round.startsAt.getTime();
}

/** The moment `ms` after the takeoff. */
export const inFlight = async (ms: number) =>
	new Date((await takeoffTime()) + ms);

/** Cash out of round `number`, the request came in at `at`. */
export const cashOutAt = (user: TestUser, number: number, at: Date) =>
	cashOut(user.id, { round: number, table: "scrap" }, at);

/** The open round took off `ms` ago and crashes at `crash`. */
export async function flownFor(ms: number, crash: number): Promise<void> {
	const startsAt = Date.now() - ms;
	await CasinoTableRoundModel.updateOne(OPEN, {
		$set: {
			closesAt: new Date(startsAt + crashTimeOf(crash) + CRASH_GRACE_MS),
			startsAt: new Date(startsAt),
		},
	});
}

/** After every round that is open now. */
export const later = () => new Date(Date.now() + 120_000);

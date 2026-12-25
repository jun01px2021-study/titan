// Shared helpers of the Daily Games test suites (test-only; never imported by
// the app).
import {
	dealLockerMatch,
	LOCKER_KINDS,
} from "@hype/contracts/daily-games/locker-match";
import {
	DailyGamePlayModel,
	DailyGamesAccountModel,
	InventoryItemModel,
	LedgerEntryModel,
	mongoose,
	ProfileModel,
	StoreItemModel,
	XpEntryModel,
} from "@hype/db";

import type { DailyPlayer } from "./account";
import { newSeed, streamsFrom } from "./deal";

let seq = 0;

export async function makePlayer(
	account?: Record<string, unknown>
): Promise<DailyPlayer> {
	seq += 1;
	const userId = new mongoose.Types.ObjectId();
	const steamId = String(76_561_198_400_000_000n + BigInt(seq));
	await ProfileModel.create({ steamId, userId });
	if (account) {
		await DailyGamesAccountModel.create({ ...account, steamId, userId });
	}
	return { steamId, userId: String(userId) };
}

/** An EXP Pack and a cosmetic that can be paid, and two that never are. */
export async function makeCatalogue() {
	const [pack, hat] = await StoreItemModel.create([
		{
			function: "ExpPack",
			name: "EXP Pack (Small)",
			price: 100,
			quality: "Common",
			type: "EXP Pack",
		},
		{
			name: "Test Hat",
			price: 100,
			quality: "Common",
			type: "Cosmetic",
		},
		{
			function: "ExpPack",
			name: "Retired EXP Pack",
			price: 1,
			quality: "Common",
			retiredAt: new Date(0),
			type: "EXP Pack",
		},
		{
			name: "Retired Hat",
			price: 100,
			quality: "Common",
			retiredAt: new Date(0),
			type: "Cosmetic",
		},
	]);
	return { hatId: String(hat?._id), packId: String(pack?._id) };
}

/** The locker picks that find all four pairs of a play's seed. */
export function perfectPicks(seed: string): number[] {
	const { lockers } = dealLockerMatch(streamsFrom(seed)(0));
	return LOCKER_KINDS.flatMap((kind) =>
		lockers.flatMap((k, i) => (k === kind ? [i] : []))
	);
}

/** A fresh seed that `fits`, so a test can choose what is rolled. */
export function seedWhere(fits: (seed: string) => boolean): string {
	for (let tries = 0; tries < 20_000; tries += 1) {
		const seed = newSeed();
		if (fits(seed)) {
			return seed;
		}
	}
	throw new Error("no seed fits");
}

/** Balances, both ledgers, items, plays and the account, for exact counts. */
export async function holdings({ userId }: DailyPlayer) {
	const [profile, gems, xp, items, plays, account] = await Promise.all([
		ProfileModel.findOne({ userId }).lean(),
		LedgerEntryModel.find({ userId }).lean(),
		XpEntryModel.find({ userId }).lean(),
		InventoryItemModel.find({ userId }).lean(),
		DailyGamePlayModel.find({ userId }).lean(),
		DailyGamesAccountModel.findOne({ userId }).lean(),
	]);
	return {
		account,
		balances: { gems: profile?.gems ?? 0, xp: profile?.score ?? 0 },
		gems,
		items,
		plays,
		xp,
	};
}

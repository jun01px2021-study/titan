// The XP packs gave above their label is taken back (#2050): career, season
// and day XP, once per pack, with one message, and nothing else.
//
// Run: TEST_DATABASE_URL=mongodb://127.0.0.1:27017/hype_test_game_exp_correction?replicaSet=rs0 bun test src/services/inventory/exp-pack-correction.test.ts
import { beforeEach, describe, expect, test } from "bun:test";
import {
	ItemHistoryModel,
	LedgerEntryModel,
	mongoose,
	NotificationModel,
	ProfileModel,
	RebirthModel,
	SeasonModel,
	SeasonPlayerModel,
	StoreItemModel,
	XpDayModel,
	XpEntryModel,
} from "@hype/db";

import { checkPlayerLedger } from "../commerce/ledger-check";
import {
	A,
	B,
	joined,
	profileOf,
	setupEconomyTests,
	simServer,
} from "../game/economy/economy.fixtures";
import {
	correctExpPacks,
	correctionMessage,
	EXP_PACK_CORRECTION_REASON,
} from "./exp-pack-correction";

setupEconomyTests();

const { ObjectId } = mongoose.Types;
const HOUR = 3_600_000;
const START = new Date("2026-12-24T12:00:00Z");
const hour = (hours: number) => new Date(START.getTime() + hours * HOUR);
/** The last rebirth, between the packs. */
const REBIRTH_AT = hour(5);

const SMALL = 200_000;
const SUPER = 2_000_000;
const PLAY = 30_000_000;

interface Use {
	at: Date;
	given: number;
	inGame: boolean;
	label: number;
}

/** In game with boosts, on the website with 3x, one after the last rebirth, and one that gave its label. */
const USES: Use[] = [
	{ at: hour(1), given: 9_900_000, inGame: true, label: SMALL },
	{ at: hour(2), given: 6_000_000, inGame: false, label: SUPER },
	{ at: hour(6), given: 9_900_000, inGame: true, label: SMALL },
	{ at: hour(7), given: SMALL, inGame: true, label: SMALL },
];
const EXTRA_BEFORE_REBIRTH = 9_700_000 + 4_000_000;
const EXTRA = EXTRA_BEFORE_REBIRTH + 9_700_000;
/** 9.9M in game was 3.3M for the season. */
const EXTRA_SEASON = 2 * 3_100_000;
const GIVEN = 26_000_000;
const SCORE = PLAY + GIVEN;
const DAY_XP = 1_000_000 + GIVEN;
const SEASON_XP = 20_000_000;

beforeEach(async () => {
	await SeasonModel.deleteMany({});
	await SeasonModel.create({
		endsAt: new Date("2027-01-01T00:00:00Z"),
		name: "Season 1",
		number: 1,
		startsAt: new Date("2026-12-01T00:00:00Z"),
		status: "active",
	});
	await StoreItemModel.insertMany(
		[SMALL, SUPER].map((xp, i) => ({
			function: `Item_EXPPack${xp}`,
			legacyId: 2520 + i,
			name: `${xp} EXP Pack`,
			price: 100,
			quality: "Common",
			type: "Consumable",
		}))
	);
});

async function record(userId: mongoose.Types.ObjectId, use: Use, i: number) {
	const item = await StoreItemModel.findOne({
		function: `Item_EXPPack${use.label}`,
	}).lean();
	if (!item) {
		throw new Error("no pack");
	}
	const rowId = new ObjectId();
	const eventId = `event-${String(rowId)}`;
	await ItemHistoryModel.create({
		at: use.at,
		event: "used",
		fromUserId: userId,
		itemId: item._id,
		location: "gone",
		rowId,
		seq: 1,
		serial: Number.parseInt(String(rowId).slice(-8), 16) + 1,
		userIds: [userId],
		via: use.inGame ? "in-game" : "applied",
		...(use.inGame ? { refId: eventId, refType: "GameEvent" } : {}),
	});
	const until = USES.slice(0, i + 1).reduce((sum, u) => sum + u.given, 0);
	await XpEntryModel.create({
		balanceAfter: PLAY + until,
		createdAt: use.at,
		delta: use.given,
		reason: use.inGame ? "game:store.use.expPack" : "inventory.use.exppack",
		refId: use.inGame ? eventId : String(rowId),
		refType: use.inGame ? "GameEvent" : "InventoryItem",
		userId,
	});
}

/** A player with 39 rebirths who used the packs of `USES`. */
async function packPlayer(steamId: string, spentXp: number) {
	const userId = (await profileOf(steamId))?.userId;
	if (!userId) {
		throw new Error("no profile");
	}
	await Promise.all([
		XpEntryModel.deleteMany({ userId }),
		XpDayModel.deleteMany({ steamId }),
		SeasonPlayerModel.deleteMany({ userId }),
		ProfileModel.updateOne(
			{ userId },
			{
				$set: { rebirth: { at: REBIRTH_AT, count: 39, spentXp }, score: SCORE },
			}
		),
	]);
	await RebirthModel.create([
		{
			at: hour(-10),
			boost: 3,
			chests: 10,
			from: 0,
			levelAfter: 1,
			levelBefore: 60,
			score: PLAY,
			spentXp: 1,
			steamId,
			to: 10,
			userId,
		},
		{
			at: REBIRTH_AT,
			boost: 3,
			chests: 29,
			from: 10,
			levelAfter: 1,
			levelBefore: 90,
			score: PLAY + 15_900_000,
			spentXp: Math.max(1, spentXp - 1),
			steamId,
			to: 39,
			userId,
		},
	]);
	await XpDayModel.create({
		date: "2026-12-24",
		gameXp: DAY_XP - 6_000_000,
		steamId,
		xp: DAY_XP,
	});
	await SeasonPlayerModel.create({
		season: 1,
		steamId,
		userId,
		xp: SEASON_XP,
	});
	for (const [i, use] of USES.entries()) {
		// biome-ignore lint/performance/noAwaitInLoops: rows in the order of use
		await record(userId, use, i);
	}
	return userId;
}

/** Everything a correction may touch, and what it may not. */
async function stateOf(steamId: string) {
	const profile = await profileOf(steamId);
	const userId = profile?.userId;
	const day = await XpDayModel.findOne({ steamId }).lean();
	const season = await SeasonPlayerModel.findOne({ userId }).lean();
	const rows = await XpEntryModel.find({
		reason: EXP_PACK_CORRECTION_REASON,
		userId,
	})
		.sort({ _id: 1 })
		.lean();
	const messages = await NotificationModel.find({
		recipientId: userId,
		type: "xp.correction",
	}).lean();
	return {
		corrections: rows.map((row) => row.delta),
		credits: profile?.credits ?? 0,
		day: day?.xp,
		gameDay: day?.gameXp,
		messages: messages.map((m) => m.message),
		rebirths: profile?.rebirth?.count,
		score: profile?.score,
		season: season?.xp,
		spentXp: profile?.rebirth?.spentXp,
		wallet: await LedgerEntryModel.countDocuments({ userId }),
	};
}

test("the message has the amount with commas", () => {
	expect(correctionMessage(1_234_567)).toBe(
		"XP potions were giving far more XP than their label because of a bug. It's fixed, and we took back the extra 1,234,567 XP. You keep the XP on the label and everything you earned by playing. You did nothing wrong."
	);
});

describe("taking back the XP above the label", () => {
	test("a dry run changes nothing and says what it would do", async () => {
		await joined(await simServer(), A);
		await packPlayer(A, 1_000_000);
		const before = await stateOf(A);
		const report = await correctExpPacks({ steamId: A, write: false });
		expect(report).toMatchObject({
			after: { score: SCORE - EXTRA, seasons: { 1: SEASON_XP - EXTRA_SEASON } },
			before: { score: SCORE, seasons: { 1: SEASON_XP } },
			extraXp: EXTRA,
			shortBy: 0,
			stopped: null,
		});
		expect(report.extras).toHaveLength(3);
		expect(await stateOf(A)).toEqual(before);
	});

	test("only the extra goes, once, and the ledger still adds up", async () => {
		await joined(await simServer(), A, B);
		const userId = await packPlayer(A, 1_000_000);
		await packPlayer(B, 1_000_000);
		const [before, other] = [await stateOf(A), await stateOf(B)];
		const correct = () => correctExpPacks({ steamId: A, write: true });
		await Promise.all([correct(), correct()]);
		const after = {
			...before,
			corrections: [-9_700_000, -4_000_000, -9_700_000],
			day: DAY_XP - EXTRA,
			gameDay: DAY_XP - 6_000_000 - 2 * 9_700_000,
			messages: [correctionMessage(EXTRA)],
			score: SCORE - EXTRA,
			season: SEASON_XP - EXTRA_SEASON,
		};
		expect(await stateOf(A)).toEqual(after);
		const { lines } = await checkPlayerLedger(String(userId));
		expect(lines.find((line) => line.currency === "xp")).toMatchObject({
			balance: SCORE - EXTRA,
			ok: true,
		});

		expect(await correct()).toMatchObject({ extras: [], extraXp: 0 });
		expect(await stateOf(A)).toEqual(after);
		expect(await stateOf(B)).toEqual(other);
	});
});

describe("a score that would fall below the XP spent on rebirths", () => {
	const SPENT = SCORE - 10_000_000;

	test("stops, with the numbers", async () => {
		await joined(await simServer(), A);
		await packPlayer(A, SPENT);
		const before = await stateOf(A);
		const report = await correctExpPacks({ steamId: A, write: true });
		expect(report.shortBy).toBe(EXTRA - 10_000_000);
		expect(report.stopped).toContain(String(EXTRA - 10_000_000));
		expect(await stateOf(A)).toEqual(before);
	});

	test("lowerSpent takes the extra from before the last rebirth off both", async () => {
		await joined(await simServer(), A);
		await packPlayer(A, SPENT);
		const report = await correctExpPacks({
			steamId: A,
			whenShort: "lowerSpent",
			write: true,
		});
		expect(report.stopped).toBeNull();
		expect(report.after.shownXp).toBe(10_000_000 - 9_700_000);
		expect(await stateOf(A)).toMatchObject({
			rebirths: 39,
			score: SCORE - EXTRA,
			spentXp: SPENT - EXTRA_BEFORE_REBIRTH,
		});
	});
});

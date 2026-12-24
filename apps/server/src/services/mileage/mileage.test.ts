// Mileage (#326): a day counts once however often and however many at once it
// is settled, away time never counts, and of two claims at once only what the
// points pay for goes through.
// Requires the local replica set: bun test apps/server/src/services/mileage
import { describe, expect, test } from "bun:test";
import {
	findMileageReward,
	MILEAGE,
	MILEAGE_REWARD_IDS,
} from "@hype/contracts/mileage";
import { siteItemLegacyId } from "@hype/contracts/site-items";
import {
	BanModel,
	FlairUnlockModel,
	GamePlaytimeDayModel,
	InventoryItemModel,
	LedgerEntryModel,
	LegacyVeteranModel,
	MileageBalanceModel,
	MileageEntryModel,
	StoreItemModel,
	UserModel,
} from "@hype/db";

import {
	makeUser,
	profileOf,
	race,
	setupTestDb,
} from "../commerce/test-helpers";
import { equipFlair } from "../flair/flair";
import { ownedFlairIds, ownsFlair } from "../flair/ownership";
import { HOURS_OF_LOOK } from "../flair/playtime-looks";
import { ensureSiteItems } from "../inventory/site-items";
import {
	itemiseEarnedFlair,
	itemiseFlairUnlocks,
} from "../inventory/site-unlocks";
import { claimMileageReward } from "./claim";
import { type MileagePlayer, settleMileage, settlePlayedDays } from "./settle";
import { mileageEntries, mileageSummary } from "./views";

setupTestDb("mileage");

const NOW = new Date("2027-02-10T12:00:00.000Z");
const TODAY = "2027-02-10";
const YESTERDAY = "2027-02-09";
const ENOUGH = MILEAGE.dayMinutes * 60;
const HAT = "hat-bowler";
const FRAME = "frame-scout";
const costOf = (id: string) => findMileageReward(id)?.cost ?? 0;

/** Joined in June, so no anniversary is near `NOW`. */
async function player(
	joinedAt = new Date("2024-06-01T00:00:00.000Z")
): Promise<MileagePlayer> {
	const userId = await makeUser({}, { joinedAt });
	return { steamId: (await profileOf(userId))?.steamId ?? "", userId };
}

const played = (
	{ steamId }: MileagePlayer,
	day: string,
	{ afk = 0, red = ENOUGH, spectator = 0 } = {}
) =>
	GamePlaytimeDayModel.updateOne(
		{ day, steamId },
		{
			$set: {
				afk,
				expiresAt: new Date("2099-01-01T00:00:00.000Z"),
				red,
				spectator,
				total: red + spectator,
			},
		},
		{ upsert: true }
	);

const rowsOf = ({ userId }: MileagePlayer) =>
	MileageEntryModel.find({ userId })
		.sort({ _id: 1 })
		.lean<
			{ balanceAfter: number; delta: number; key: string; kind: string }[]
		>();

const balanceOf = async ({ userId }: MileagePlayer) =>
	(await MileageBalanceModel.findOne({ userId }).lean<{ balance: number }>())
		?.balance ?? 0;

/** The balance is the sum of the ledger, and every row says so on its way. */
async function expectBooks(who: MileagePlayer): Promise<void> {
	let sum = 0;
	for (const row of await rowsOf(who)) {
		sum += row.delta;
		expect(row.balanceAfter).toBe(sum);
	}
	expect(await balanceOf(who)).toBe(sum);
}

/** Points without the days behind them, with a ledger row that says so. */
async function withPoints(balance: number): Promise<MileagePlayer> {
	const who = await player();
	await MileageBalanceModel.create({ balance, earned: balance, ...who });
	await MileageEntryModel.create({
		balanceAfter: balance,
		day: YESTERDAY,
		delta: balance,
		key: `day:${YESTERDAY}`,
		kind: "day",
		...who,
	});
	return who;
}

describe("days played", () => {
	test("a day pays once, however often it is settled", async () => {
		const who = await player();
		await played(who, TODAY);
		expect(await settleMileage(who, NOW)).toBe(MILEAGE.dayPoints);
		await played(who, TODAY, { red: ENOUGH * 8 });
		expect(await settleMileage(who, NOW)).toBe(0);
		expect(await rowsOf(who)).toHaveLength(1);
		await expectBooks(who);
	});

	test("settled many times at once, each day still pays once", async () => {
		const who = await player();
		await played(who, YESTERDAY);
		await played(who, TODAY);
		const { failed, ok } = await race(8, () => settleMileage(who, NOW));
		expect(failed).toEqual([]);
		expect(ok.reduce((sum, points) => sum + points, 0)).toBe(
			2 * MILEAGE.dayPoints
		);
		expect((await rowsOf(who)).map((row) => row.key)).toEqual([
			`day:${YESTERDAY}`,
			`day:${TODAY}`,
		]);
		await expectBooks(who);
	});

	test("a new day beside one already paid, at once", async () => {
		const who = await player();
		await played(who, YESTERDAY);
		await settleMileage(who, NOW);
		await played(who, TODAY);
		await race(5, () => settleMileage(who, NOW));
		expect(await balanceOf(who)).toBe(2 * MILEAGE.dayPoints);
		await expectBooks(who);
	});

	test("away, spectating or too short earns nothing", async () => {
		const away = await player();
		await played(away, TODAY, { afk: ENOUGH * 4, red: ENOUGH * 4 + 60 });
		const watching = await player();
		await played(watching, TODAY, { red: 0, spectator: ENOUGH * 4 });
		const short = await player();
		await played(short, TODAY, { red: ENOUGH - 1 });
		for (const who of [away, watching, short]) {
			// biome-ignore lint/performance/noAwaitInLoops: one player at a time
			expect(await settleMileage(who, NOW)).toBe(0);
			expect(await rowsOf(who)).toEqual([]);
		}
	});

	test("days before the start day are never paid", async () => {
		const who = await player();
		await played(who, "2026-12-25");
		expect(await settleMileage(who, new Date("2026-12-25T20:00:00Z"))).toBe(0);
		expect(await settleMileage(who, new Date("2026-12-27T20:00:00Z"))).toBe(0);
		expect(await rowsOf(who)).toEqual([]);
	});

	test("a banned player gets nothing while the ban runs", async () => {
		const who = await player();
		await played(who, TODAY);
		const ban = await BanModel.create({
			lengthSeconds: 0,
			permanent: true,
			reason: "Aimbot",
			steamId: who.steamId,
		});
		expect(await settleMileage(who, NOW)).toBe(0);
		await BanModel.deleteOne({ _id: ban._id });
		expect(await settleMileage(who, NOW)).toBe(MILEAGE.dayPoints);
	});

	test("the job pays everyone who played, and a second run nobody", async () => {
		await GamePlaytimeDayModel.deleteMany({});
		const first = await player();
		const second = await player();
		await played(first, TODAY);
		await played(second, YESTERDAY);
		await played(second, TODAY);
		expect(await settlePlayedDays(NOW)).toEqual({
			failed: 0,
			paid: 2,
			points: 3 * MILEAGE.dayPoints,
		});
		expect(await settlePlayedDays(NOW)).toEqual({
			failed: 0,
			paid: 0,
			points: 0,
		});
	});
});

describe("anniversaries", () => {
	const joined = new Date("2020-02-05T18:00:00.000Z");

	test("paid once, with the first day played in its window", async () => {
		const who = await player(joined);
		expect(await settleMileage(who, NOW)).toBe(0);
		await played(who, YESTERDAY);
		await played(who, TODAY);
		await race(4, () => settleMileage(who, NOW));
		const paid = (await rowsOf(who)).filter((r) => r.kind === "anniversary");
		expect(paid).toMatchObject([
			{ delta: 7 * MILEAGE.anniversaryPerYear, key: "anniversary:2027" },
		]);
		await expectBooks(who);
	});

	test("the page offers it until it is paid, then the next one", async () => {
		const who = await player(joined);
		expect((await mileageSummary(who, NOW)).anniversary).toEqual({
			day: "2027-02-05",
			open: true,
			points: 7 * MILEAGE.anniversaryPerYear,
			years: 7,
		});
		await played(who, TODAY);
		const after = await mileageSummary(who, NOW);
		expect(after.anniversary).toMatchObject({ day: "2028-02-05", open: false });
		expect(after.today).toEqual({ minutes: MILEAGE.dayMinutes, paid: true });
		expect(after.balance).toBe(
			MILEAGE.dayPoints + 7 * MILEAGE.anniversaryPerYear
		);
	});

	test("an old account without a join date has the day of the old roster", async () => {
		const none = new Date(0);
		const who = await player(none);
		await UserModel.collection.updateOne(
			{ _id: who.userId },
			{ $set: { createdAt: none } }
		);
		expect((await mileageSummary(who, NOW)).anniversary).toBeNull();
		await LegacyVeteranModel.collection.insertOne({
			joinedAt: joined,
			legacyId: 326,
			steamId: who.steamId,
		});
		expect((await mileageSummary(who, NOW)).anniversary).toMatchObject({
			day: "2027-02-05",
			years: 7,
		});
	});
});

describe("claiming a look", () => {
	test("two looks at once with points for one: one goes through", async () => {
		const who = await withPoints(costOf(FRAME));
		const ids = [HAT, FRAME];
		// Together they cost more than the balance.
		expect(costOf(HAT) + costOf(FRAME)).toBeGreaterThan(costOf(FRAME));
		const { failed, ok } = await race(2, (i) =>
			claimMileageReward(who, ids[i] ?? "", `two-looks-${i}`)
		);
		expect(ok).toHaveLength(1);
		expect(failed).toMatchObject([{ code: "NOT_ENOUGH_MILEAGE" }]);
		expect(
			await FlairUnlockModel.countDocuments({ steamId: who.steamId })
		).toBe(1);
		await expectBooks(who);
	});

	test("the same look twice at once: paid once", async () => {
		const who = await withPoints(costOf(HAT) * 3);
		const { failed, ok } = await race(3, (i) =>
			claimMileageReward(who, HAT, `same-look-${i}`)
		);
		expect(ok).toHaveLength(1);
		for (const error of failed) {
			expect(error).toMatchObject({ code: "MILEAGE_REWARD_OWNED" });
		}
		expect(await balanceOf(who)).toBe(costOf(HAT) * 2);
		await expectBooks(who);
	});

	test("the same request again answers the first claim", async () => {
		const who = await withPoints(costOf(HAT) * 3);
		const { failed, ok } = await race(3, () =>
			claimMileageReward(who, HAT, "one-request")
		);
		expect(failed).toEqual([]);
		expect(ok.filter((claim) => !claim.replayed)).toHaveLength(1);
		expect(await claimMileageReward(who, HAT, "one-request")).toEqual({
			balance: costOf(HAT) * 2,
			cost: costOf(HAT),
			itemId: HAT,
			replayed: true,
		});
		await expectBooks(who);
	});

	test("a claim beside a payment loses neither", async () => {
		const who = await withPoints(costOf(HAT));
		await played(who, TODAY);
		const [claim, points] = await Promise.all([
			claimMileageReward(who, HAT, "beside-a-day"),
			settleMileage(who, NOW),
		]);
		expect(claim.itemId).toBe(HAT);
		expect(points).toBe(MILEAGE.dayPoints);
		expect(await balanceOf(who)).toBe(MILEAGE.dayPoints);
	});

	test("refused: too little, owned, or not on the list", async () => {
		const poor = await withPoints(costOf(HAT) - 1);
		await expect(claimMileageReward(poor, HAT, "poor")).rejects.toMatchObject({
			code: "NOT_ENOUGH_MILEAGE",
		});
		const owner = await withPoints(costOf(HAT));
		await FlairUnlockModel.create({ itemId: HAT, steamId: owner.steamId });
		await expect(claimMileageReward(owner, HAT, "owner")).rejects.toMatchObject(
			{ code: "MILEAGE_REWARD_OWNED" }
		);
		await expect(
			claimMileageReward(owner, "hat-sprout", "unlisted")
		).rejects.toMatchObject({ code: "MILEAGE_REWARD_NOT_FOUND" });
		expect(await balanceOf(poor)).toBe(costOf(HAT) - 1);
		expect(await balanceOf(owner)).toBe(costOf(HAT));
		expect(await rowsOf(owner)).toHaveLength(1);
	});

	test("the look is worn, and never becomes a copy to sell", async () => {
		const who = await withPoints(costOf(HAT));
		await claimMileageReward(who, HAT, "kept");
		await ensureSiteItems();
		await race(3, () => itemiseFlairUnlocks());
		expect(await itemiseEarnedFlair(who, HAT)).toBe(false);
		const item = await StoreItemModel.findOne({
			legacyId: siteItemLegacyId({ id: HAT, source: "flair" }),
		}).lean();
		expect(item).not.toBeNull();
		expect(
			await InventoryItemModel.countDocuments({
				itemId: item?._id,
				userId: who.userId,
			})
		).toBe(0);
		expect(await ownsFlair(who.steamId, HAT)).toBe(true);
		expect((await ownedFlairIds(who.steamId)).kept).toEqual([HAT]);
		const { equipped } = await equipFlair(who.steamId, "hat", HAT);
		expect(equipped.hat).toBe(HAT);
	});

	test("no wallet currency moves, and the ledger lists it all", async () => {
		const who = await withPoints(costOf(HAT) + 5);
		await claimMileageReward(who, HAT, "history");
		expect(await LedgerEntryModel.countDocuments({ userId: who.userId })).toBe(
			0
		);
		const first = await mileageEntries(who, { limit: 1 });
		expect(first.items).toMatchObject([
			{ balanceAfter: 5, delta: -costOf(HAT), itemId: HAT, kind: "reward" },
		]);
		const rest = await mileageEntries(who, {
			cursor: first.nextCursor ?? undefined,
			limit: 1,
		});
		expect(rest.items).toMatchObject([{ day: YESTERDAY, kind: "day" }]);
		expect(rest.nextCursor).toBeNull();
	});
});

test("no reward is a look that hours gave", () => {
	const free = new Set(Object.keys(HOURS_OF_LOOK));
	expect(MILEAGE_REWARD_IDS.filter((id) => free.has(id))).toEqual([]);
});

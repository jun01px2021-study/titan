// The Machine Attacks bonus paid late (#1789): the records decide, each finish
// is paid once, flat, with the usual level rewards and no message.
//
// Run: TEST_DATABASE_URL=mongodb://127.0.0.1:27017/hype_test_game_economy?replicaSet=rs0 \
//      bun test src/services/game/economy/episode-payback.test.ts
import { describe, expect, test } from "bun:test";
import {
	GamePresenceModel,
	ItemHistoryModel,
	LedgerEntryModel,
	mongoose,
	NotificationModel,
	ProfileModel,
	XpDayModel,
	XpEntryModel,
} from "@hype/db";

import {
	A,
	B,
	C,
	joined,
	profileOf,
	seedChests,
	setupEconomyTests,
	simServer,
} from "./economy.fixtures";
import {
	EPISODE_PAYBACK_REASON,
	type EpisodeFinish,
	parseFinishes,
	payEpisodeBonus,
} from "./episode-payback";

setupEconomyTests();

const AT = new Date("2026-12-20T12:00:00Z");
const MINUTE = 60_000;
const LIMIT = 1_300_000;

const later = (minutes: number) => new Date(AT.getTime() + minutes * MINUTE);

const finish = (steamId: string, at: Date = AT): EpisodeFinish => ({
	at,
	map: "mvm_ma_ep1_3_v4",
	server: "test",
	steamId,
});

async function userIdOf(steamId: string) {
	const profile = await profileOf(steamId);
	if (!profile?.userId) {
		throw new Error("no profile");
	}
	return profile.userId;
}

/** A session from an hour before to an hour after the finish. */
const session = (steamId: string, credited?: Record<string, number>) =>
	GamePresenceModel.create({
		credited,
		endedAt: later(60),
		installId: "test",
		lastSeenAt: later(60),
		serverId: new mongoose.Types.ObjectId(),
		sessionId: `test:${steamId}`,
		startedAt: later(-60),
		steamId,
	});

const oldBonus = async (steamId: string, createdAt: Date) =>
	XpEntryModel.create({
		balanceAfter: 3000,
		createdAt,
		delta: 3000,
		reason: "game:xp",
		userId: await userIdOf(steamId),
	});

const rowsOf = async (steamId: string) =>
	XpEntryModel.find({
		reason: EPISODE_PAYBACK_REASON,
		userId: await userIdOf(steamId),
	}).lean();

const run = (finishes: EpisodeFinish[], write = true) =>
	payEpisodeBonus({ finishes, maxXp: LIMIT, write });

describe("the list from the server logs", () => {
	test("one finish per player, the same line twice counts once", () => {
		const line = JSON.stringify({
			at: AT.toISOString(),
			map: "mvm_ma_ep1_3_v4",
			players: [A, B],
			server: "test",
		});
		expect(parseFinishes(`${line}\n\n${line}\n`)).toEqual([
			finish(A),
			finish(B),
		]);
	});

	test("a broken line stops it", () => {
		expect(() => parseFinishes('{"map":"x","players":[]}')).toThrow("Line 1");
		expect(() =>
			parseFinishes(
				JSON.stringify({ at: AT, map: "x", players: ["1"], server: "s" })
			)
		).toThrow("Line 1");
	});
});

describe("paying the bonus late", () => {
	test("the records decide, and what they cannot settle is paid", async () => {
		await seedChests();
		await joined(await simServer(), A, B, C);
		await session(A);
		await session(B, { "xp:episodeCompleted": 2_000_000 });
		await oldBonus(B, new Date(AT.getTime() + 5000));

		// A: no episode XP. B: paid at AT, not half an hour later. C: no session.
		const list = [finish(A), finish(B), finish(B, later(30)), finish(C)];
		const dry = await run(list, false);
		expect(dry).toMatchObject({
			alreadyPaid: 1,
			finishes: 3,
			players: 3,
			unsettled: 2,
			xp: 6000,
		});
		expect(await rowsOf(A)).toHaveLength(0);

		const paid = await run(list);
		expect(paid).toMatchObject({
			alreadyPaid: 1,
			failed: 0,
			finishes: 3,
			players: 3,
			xp: 6000,
		});
		const rows = await rowsOf(B);
		expect(rows).toHaveLength(1);
		expect(rows[0]?.delta).toBe(2000);
	});

	test("a second run and a run at the same time pay nothing more", async () => {
		await seedChests();
		await joined(await simServer(), A);
		await session(A);
		const before = (await profileOf(A))?.score ?? 0;
		const list = [finish(A), finish(A, later(20))];
		await Promise.all([run(list), run(list)]);
		expect(await rowsOf(A)).toHaveLength(2);
		expect((await profileOf(A))?.score).toBe(before + 4000);
		expect(await run(list)).toMatchObject({
			finishes: 0,
			paidBefore: 2,
			players: 0,
			xp: 0,
		});
	});

	test("flat XP, the usual level rewards and no message", async () => {
		await seedChests();
		await joined(await simServer(), A);
		await session(A);
		const userId = await userIdOf(A);
		// Level 4 to 6 since the last of three rebirths.
		await ProfileModel.updateOne(
			{ userId },
			{
				$set: {
					"rebirth.count": 3,
					"rebirth.spentXp": 100_000,
					score: 104_500,
				},
			}
		);
		const notices = await NotificationModel.countDocuments({});
		const dry = await run([finish(A)], false);
		expect(dry).toMatchObject({ levels: 2, xp: 2000 });
		const paid = await run([finish(A)]);
		expect(paid).toMatchObject({ failed: 0, levels: 2, xp: 2000 });
		const profile = await profileOf(A);
		expect(profile?.score).toBe(106_500);
		const credits = await LedgerEntryModel.find({
			reason: "site:levelUp",
			userId,
		}).lean();
		expect(credits).toHaveLength(2);
		expect(credits.reduce((sum, row) => sum + row.delta, 0)).toBe(paid.cents);
		expect(
			await ItemHistoryModel.countDocuments({
				holderId: userId,
				refType: "EpisodeFinish",
			})
		).toBe(2);
		expect(await NotificationModel.countDocuments({})).toBe(notices);
		const days = await XpDayModel.find({ steamId: A }).lean();
		expect(days.reduce((sum, day) => sum + day.xp, 0)).toBe(2000);
		expect(days.reduce((sum, day) => sum + day.gameXp, 0)).toBe(0);
	});

	test("stops above the limit, and leaves out who has no profile", async () => {
		await seedChests();
		await joined(await simServer(), A);
		const list = [finish(A), finish(B)];
		await expect(
			payEpisodeBonus({ finishes: list, maxXp: 1999, write: true })
		).rejects.toThrow("nothing was paid");
		expect(await rowsOf(A)).toHaveLength(0);
		expect(await run(list)).toMatchObject({ finishes: 1, noProfile: 1 });
	});
});

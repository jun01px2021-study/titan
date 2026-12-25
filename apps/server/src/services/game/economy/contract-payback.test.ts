// Won team contracts the website refused, paid late (#1990): each reward once,
// flat, with a staff log line, and nothing for a run that was closed.
//
// Run: TEST_DATABASE_URL=mongodb://127.0.0.1:27017/hype_test_game_economy?replicaSet=rs0 \
//      bun test src/services/game/economy/contract-payback.test.ts
import { describe, expect, test } from "bun:test";
import {
	GameEventModel,
	GameSideQuestRunModel,
	mongoose,
	NotificationModel,
	ServerLogModel,
	XpEntryModel,
} from "@hype/db";

import {
	CONTRACT_PAYBACK_REASON,
	payRefusedContracts,
	REFUSED_RUNS,
} from "./contract-payback";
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

setupEconomyTests();

const AT = new Date("2026-12-24T12:00:00Z");
const LIMIT = 9500;
const STAFF_LINE = /was not paid, #1990/u;
const [GIANT = "", MATH = "", QUIZ = ""] = REFUSED_RUNS;
const serverId = new mongoose.Types.ObjectId();
let seq = 0;

interface Refusal {
	closed?: boolean;
	outcome?: string;
	team?: "blue" | "both" | "red";
}

/** A refused win with its run row, as the server and the website left them. */
async function refused(
	runKey: string,
	contributors: string[],
	{ closed = false, outcome = "won", team = "both" }: Refusal = {}
) {
	seq += 1;
	await GameEventModel.create({
		class: "value",
		code: team === "both" ? "INVALID_PAYLOAD" : "EXPIRED",
		eventId: `payback:${seq}`,
		expiresAt: new Date(Date.now() + 86_400_000),
		installId: "payback",
		occurredAt: AT,
		payload: { contributors, entry: "math", outcome, runKey, team },
		payloadHash: "test",
		receivedAt: AT,
		seq,
		serverId,
		status: "rejected",
		type: "teamcontracts.complete",
	});
	await GameSideQuestRunModel.create({
		completedAt: closed ? AT : null,
		endsAt: AT,
		kind: "math",
		runKey,
		serverId,
		startedAt: AT,
		team,
	});
}

async function rowsOf(steamId: string) {
	const profile = await profileOf(steamId);
	if (!profile?.userId) {
		throw new Error("no profile");
	}
	return XpEntryModel.find({
		reason: CONTRACT_PAYBACK_REASON,
		userId: profile.userId,
	}).lean();
}

const staffLines = () => ServerLogModel.countDocuments({ message: STAFF_LINE });

const run = (write = true, maxXp = LIMIT) =>
	payRefusedContracts({ maxXp, write });

describe("paying refused team contracts late", () => {
	test("each helper of each run once, a second run pays nothing", async () => {
		await seedChests();
		await joined(await simServer(), A, B);
		await refused(GIANT, [A, B], { team: "red" });
		await refused(MATH, [A]);
		const [scoreA, scoreB] = [
			(await profileOf(A))?.score ?? 0,
			(await profileOf(B))?.score ?? 0,
		];
		const lines = await staffLines();
		const notices = await NotificationModel.countDocuments({});

		const plan = { noProfile: 0, players: 2, rewards: 3, wins: 2, xp: 1500 };
		expect(await run(false)).toMatchObject(plan);
		expect(await rowsOf(A)).toHaveLength(0);
		expect(await staffLines()).toBe(lines);

		expect(await run()).toMatchObject({ ...plan, failed: 0 });
		expect((await profileOf(A))?.score).toBe(scoreA + 1000);
		expect((await profileOf(B))?.score).toBe(scoreB + 500);
		expect(await staffLines()).toBe(lines + 3);
		expect(await NotificationModel.countDocuments({})).toBe(notices);

		expect(await run()).toMatchObject({ paidBefore: 3, rewards: 0, xp: 0 });
		expect(await rowsOf(A)).toHaveLength(2);
		expect(await staffLines()).toBe(lines + 3);
	});

	test("two runs at the same time pay once", async () => {
		await seedChests();
		await joined(await simServer(), A);
		await refused(GIANT, [A], { team: "red" });
		await Promise.all([run(), run()]);
		expect(await rowsOf(A)).toHaveLength(1);
	});

	test("leaves out closed, lost, blue and other runs, and no profile", async () => {
		await seedChests();
		await joined(await simServer(), A);
		await refused(GIANT, [A], { closed: true });
		await refused(MATH, [A], { outcome: "failed" });
		await refused(QUIZ, [A], { team: "blue" });
		await refused("tc-1-0000", [A]);
		await refused(REFUSED_RUNS[3] ?? "", [C]);
		expect(await run()).toMatchObject({
			noProfile: 1,
			rewards: 0,
			unclear: 1,
			wins: 2,
			xp: 0,
		});
		expect(await rowsOf(A)).toHaveLength(0);
	});

	test("stops above the limit before the first payment", async () => {
		await seedChests();
		await joined(await simServer(), A, B);
		await refused(GIANT, [A, B]);
		await expect(run(true, 999)).rejects.toThrow("nothing was paid");
		expect(await rowsOf(A)).toHaveLength(0);
	});
});

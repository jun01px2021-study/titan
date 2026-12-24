// Art piece drops (#301): a round pays for the minutes a player was there, a
// catalog without pieces drops none, and the site shows what the game does not.
import { describe, expect, test } from "bun:test";
import { ART_DROPS, artOfItem } from "@hype/contracts/art-pieces";
import { GamePresenceModel, StoreItemModel } from "@hype/db";

import { ensureArtItems } from "../../inventory/art-items";
import type { EventCtx } from "../core/registry";
import { dropMissionArt, dropRoundArt, paidSeconds } from "./art-drops";
import {
	A,
	B,
	joined,
	profileOf,
	serverCtx,
	setupEconomyTests,
	simServer,
} from "./economy.fixtures";

setupEconomyTests();

const session = undefined as unknown as EventCtx["session"];

interface Grant {
	reason: string;
	rewards: { found?: unknown; itemRef: string }[];
	userId: string;
}

/** A context that only notes what was granted. */
async function noting(sim: Awaited<ReturnType<typeof simServer>>) {
	const grants: Grant[] = [];
	const grant = (
		userId: unknown,
		rewards: Grant["rewards"],
		opts: { reason: string }
	) => {
		grants.push({ reason: opts.reason, rewards, userId: String(userId) });
		return Promise.resolve({});
	};
	const ctx = {
		occurredAt: new Date(),
		rewards: { grant },
		server: await serverCtx(sim),
		session,
	} as unknown as EventCtx;
	return { ctx, grants };
}

const players = [{ steamId: A }, { steamId: B }];

/** Both players joined this many minutes ago. */
const here = (minutes: number) =>
	GamePresenceModel.updateMany(
		{},
		{ $set: { startedAt: new Date(Date.now() - minutes * 60_000) } }
	);

describe("art piece drops", () => {
	test("a round pays the minutes the player was there, up to a limit", () => {
		const end = new Date("2026-12-25T12:00:00Z");
		const before = (minutes: number) =>
			new Date(end.getTime() - minutes * 60_000);
		expect(paidSeconds(600, before(60), end)).toBe(600);
		expect(paidSeconds(600, before(2), end)).toBe(120);
		expect(paidSeconds(80_000, before(2000), end)).toBe(
			ART_DROPS.roundMinutesMax * 60
		);
		expect(paidSeconds(600, before(-1), end)).toBe(0);
	});

	test("a round gives a random piece to each lucky player", async () => {
		const sim = await simServer();
		await joined(sim, A);
		await joined(sim, B);
		await here(20);
		const { ctx, grants } = await noting(sim);
		const round = { players, seconds: 600 };
		// Every second of the round is a win, but the catalog has no pieces yet.
		expect(await dropRoundArt(ctx, round, 600)).toEqual([]);
		await ensureArtItems();
		const drops = await dropRoundArt(ctx, round, 600);
		expect(drops.map(({ steamId }) => steamId)).toEqual([A, B]);
		expect(grants.map(({ userId }) => userId)).toEqual([
			String((await profileOf(A))?.userId),
			String((await profileOf(B))?.userId),
		]);
		for (const { reason, rewards } of grants) {
			expect(reason).toBe("loot:match");
			expect(rewards[0]?.found).toEqual({ method: "drop", untold: true });
			// biome-ignore lint/performance/noAwaitInLoops: two reads of a test
			const item = await StoreItemModel.findById(rewards[0]?.itemRef).lean();
			expect(artOfItem(item?.legacyId)?.piece).toBeGreaterThan(0);
		}
	});

	test("nobody is paid for a round they were not there for", async () => {
		await ensureArtItems();
		const sim = await simServer();
		await joined(sim, A);
		await here(20);
		const { ctx } = await noting(sim);
		const drops = await dropRoundArt(ctx, { players, seconds: 600 }, 600);
		expect(drops.map(({ steamId }) => steamId)).toEqual([A]);
		expect(await dropRoundArt(ctx, { players: [], seconds: 600 }, 600)).toEqual(
			[]
		);
	});

	test("a mission gives one to each lucky player with an account", async () => {
		await ensureArtItems();
		const sim = await simServer();
		await joined(sim, A);
		const { ctx, grants } = await noting(sim);
		const drops = await dropMissionArt(ctx, ["76561190000000001", A], 1);
		expect(drops.map(({ steamId }) => steamId)).toEqual([A]);
		expect(grants.map(({ reason }) => reason)).toEqual(["loot:mission"]);
	});
});

// GET /api/casino/lottery/:id/participants (titantf/titan#1227): public,
// cached for signed-out visitors only, 404 for an unknown round.
import { beforeEach, describe, expect, test } from "bun:test";

import { LotteryTicketModel, mongoose } from "@hype/db";

import { buildTestClient, errorCode } from "../services/casino/test-app";
import {
	clearCollections,
	makeUser,
	setupTestDb,
	testDbUrl,
} from "../services/casino/test-helpers";

process.env.DATABASE_URL = testDbUrl("routes_casino_participants");
process.env.JOBS_ENABLED = "false";
const { lotteryParticipantsRoutes } = await import("./casino-participants");
const { ensureOpenLottery } = await import("../services/casino/lottery");
const { get } = await buildTestClient("/api/casino", (app) => {
	app.route("/api/casino", lotteryParticipantsRoutes);
});

setupTestDb("routes_casino_participants");
beforeEach(clearCollections);

interface Body {
	items: { mine: boolean; player: { name: string }; tickets: number }[];
	total: number;
}

describe("GET /lottery/:id/participants", () => {
	test("lists the round's players; public cache only when signed out", async () => {
		const u = await makeUser({}, "player");
		const lottery = await ensureOpenLottery();
		await LotteryTicketModel.create({
			lotteryId: lottery._id,
			steamId: u.steamId,
			ticket: 1,
			userId: u.userId,
		});
		const path = `/lottery/${lottery._id}/participants`;

		const anon = await get(path);
		expect(anon.status).toBe(200);
		expect(anon.headers.get("cache-control")).toContain("public");
		const body = (await anon.json()) as Body;
		expect(body.total).toBe(1);
		expect(body.items[0]).toMatchObject({
			mine: false,
			player: { name: "player" },
			tickets: 1,
		});

		const own = await get(path, u.id);
		expect(own.status).toBe(200);
		expect(own.headers.get("cache-control") ?? "").not.toContain("public");
		expect(((await own.json()) as Body).items[0]?.mine).toBe(true);
	});

	test("an unknown round is 404, a bad id 400", async () => {
		const missing = await get(
			`/lottery/${new mongoose.Types.ObjectId()}/participants`
		);
		expect(missing.status).toBe(404);
		expect(await errorCode(missing)).toBe("NOT_FOUND");
		expect((await get("/lottery/nope/participants")).status).toBe(400);
	});
});

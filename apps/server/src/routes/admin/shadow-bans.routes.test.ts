// Shadow bans over the API (#261): who may give and lift one, how long it may
// last, that it ends by itself, and that nothing outside the staff pages gives
// it away: no notification, no Discord post, no public or own route.
import { beforeAll, describe, expect, test } from "bun:test";
import type {
	ShadowBanGivenResponse,
	ShadowBansResponse,
} from "@hype/contracts/shadow-bans";
import {
	BanModel,
	NotificationModel,
	ServerLogModel,
	ShadowBanModel,
} from "@hype/db";

import type { SessionUser } from "../../testing/session-users";
import { errorCode } from "../../testing/test-client";
import { loadParityAdminSuite } from "./parity-admin.fixtures";

const { call, makeUser, staff, webhook } = await loadParityAdminSuite();

const REASON = "Spins and never misses a head";
const SHADOW = /shadow/i;
const DAY_MS = 86_400_000;

beforeAll(async () => {
	await ShadowBanModel.init();
});

const json = async <T>(res: Response) => (await res.json()) as T;

async function refused(res: Response, status: number, code: string) {
	expect(`${res.status} ${await errorCode(res)}`).toBe(`${status} ${code}`);
}

const give = (by: SessionUser, target: SessionUser, body = {}) =>
	call("POST", `/api/admin/users/${target.id}/shadow-bans`, {
		body: { days: 3, reason: REASON, ...body },
		user: by,
	});

async function given(by: SessionUser, target: SessionUser) {
	const res = await give(by, target);
	expect(res.status).toBe(200);
	return (await json<ShadowBanGivenResponse>(res)).id;
}

const lift = (by: SessionUser, id: string) =>
	call("POST", `/api/admin/shadow-bans/${id}/lift`, {
		body: { reason: "Watched the demo, it was fair play" },
		user: by,
	});

const list = (by: SessionUser, target: SessionUser) =>
	call("GET", `/api/admin/users/${target.id}/shadow-bans`, { user: by });

const onPlayer = async (by: SessionUser, target: SessionUser) =>
	json<ShadowBansResponse>(await list(by, target));

const logsOf = (id: string) =>
	ServerLogModel.find({ target: `shadow-ban:${id}` })
		.sort({ _id: 1 })
		.lean();

describe("giving a shadow ban", () => {
	test("staff give one to players only, below their own role", async () => {
		const player = await makeUser("user");
		await refused(await give(player, player), 403, "FORBIDDEN");
		await refused(await give(staff.mod, staff.mod), 400, "CANNOT_MODIFY_SELF");
		await refused(await give(staff.mod, staff.admin), 403, "FORBIDDEN");
		await refused(await give(staff.admin, staff.mod), 409, "TARGET_IS_STAFF");
		expect(await ShadowBanModel.countDocuments({ userId: player.id })).toBe(0);
	});

	test("it needs a reason and an end date below a staff vote", async () => {
		const player = await makeUser("user");
		for (const body of [
			{ days: 0 },
			{ days: 31 },
			{ days: null },
			{ reason: "x" },
		]) {
			// biome-ignore lint/performance/noAwaitInLoops: one refusal at a time
			expect((await give(staff.mod, player, body)).status).toBe(400);
		}
		const { canGive, maxDays } = await onPlayer(staff.mod, player);
		expect(canGive).toBe(true);
		await refused(
			await give(staff.mod, player, { days: maxDays + 1 }),
			400,
			"SHADOW_BAN_TOO_LONG"
		);
	});

	test("one at a time, in the player's history and in the staff log", async () => {
		const player = await makeUser("user");
		const id = await given(staff.mod, player);
		await refused(
			await give(staff.admin, player),
			409,
			"ALREADY_SHADOW_BANNED"
		);
		const seen = await onPlayer(staff.mod, player);
		expect(seen.canGive).toBe(false);
		expect(seen.items).toHaveLength(1);
		expect(seen.items[0]).toMatchObject({
			active: true,
			canDecide: true,
			givenBy: { id: staff.mod.id },
			id,
			reason: REASON,
		});
		const [log] = await logsOf(id);
		expect(log?.message).toContain(player.steamId);
		expect(log?.message).toContain("3 days");
		expect(log?.message).toContain(REASON);
	});
});

describe("the end of a shadow ban", () => {
	test("whoever gave it or an admin lifts it, once", async () => {
		const player = await makeUser("user");
		const otherMod = await makeUser("mod");
		const id = await given(staff.mod, player);
		await refused(await lift(player, id), 403, "FORBIDDEN");
		await refused(await lift(otherMod, id), 403, "FORBIDDEN");
		expect((await lift(staff.admin, id)).status).toBe(200);
		await refused(await lift(staff.mod, id), 409, "SHADOW_BAN_ENDED");
		const seen = await onPlayer(staff.mod, player);
		expect(seen.canGive).toBe(true);
		expect(seen.items[0]).toMatchObject({
			active: false,
			canDecide: false,
			liftedBy: { id: staff.admin.id },
			liftReason: "Watched the demo, it was fair play",
		});
		expect(await logsOf(id)).toHaveLength(2);
	});

	test("it ends by itself at its end date, and stays in the history", async () => {
		const player = await makeUser("user");
		const id = await given(staff.mod, player);
		await ShadowBanModel.updateOne(
			{ _id: id },
			{ $set: { expiresAt: new Date(Date.now() - DAY_MS) } }
		);
		const seen = await onPlayer(staff.mod, player);
		expect(seen.canGive).toBe(true);
		expect(seen.items[0]).toMatchObject({
			active: false,
			canDecide: false,
			liftedAt: null,
		});
		await refused(await lift(staff.mod, id), 409, "SHADOW_BAN_ENDED");
		await given(staff.mod, player);
		expect((await onPlayer(staff.mod, player)).items).toHaveLength(2);
	});
});

describe("nobody but staff finds out", () => {
	test("no notification, Discord post or normal ban comes of it", async () => {
		const player = await makeUser("user");
		const id = await given(staff.mod, player);
		expect((await lift(staff.mod, id)).status).toBe(200);
		await given(staff.mod, player);
		expect(
			await NotificationModel.countDocuments({ recipientId: player.id })
		).toBe(0);
		expect(await BanModel.countDocuments({ userId: player.id })).toBe(0);
		expect(webhook.posted.map((post) => JSON.stringify(post.body))).toEqual([]);
	});

	test("the player and visitors read nothing about it", async () => {
		const player = await makeUser("user");
		const id = await given(staff.mod, player);
		await refused(await list(player, player), 403, "FORBIDDEN");
		for (const path of [
			`/api/core/bans?q=${player.steamId}`,
			`/api/core/bans/status?steamId=${player.steamId}`,
			"/api/core/me",
			"/api/me/trade-ban",
			`/api/social/profiles/${player.steamId}`,
			`/api/social/profiles/${player.steamId}/bans`,
		]) {
			for (const user of [player, undefined]) {
				// biome-ignore lint/performance/noAwaitInLoops: one page at a time
				const text = await (await call("GET", path, { user })).text();
				expect(text).not.toMatch(SHADOW);
				expect(text).not.toContain(REASON);
				expect(text).not.toContain(id);
			}
		}
	});
});

// Trade bans over the API (#1695): who may give, lift and answer, the staff
// lists and the queue count, the player's own page without staff names, one
// appeal per ban, and that a trade ban leaves the rest of the account open.
import { beforeAll, describe, expect, test } from "bun:test";
import type {
	OwnTradeBanResponse,
	TradeBanGivenResponse,
	TradeBanListResponse,
	TradeBansResponse,
} from "@hype/contracts/trade-bans";
import { NotificationModel, ServerLogModel, TradeBanModel } from "@hype/db";

import type { SessionUser } from "../../testing/session-users";
import { errorCode } from "../../testing/test-client";
import { loadParityAdminSuite } from "./parity-admin.fixtures";

const { call, makeUser, staff } = await loadParityAdminSuite();

const REASON = "Took items and never paid";
const APPEAL = "I sent the items back, please look at the trade again.";
const LIFTED = /lifted the trade ban/;

beforeAll(async () => {
	await TradeBanModel.init();
});

const json = async <T>(res: Response) => (await res.json()) as T;

async function refused(res: Response, status: number, code: string) {
	expect(`${res.status} ${await errorCode(res)}`).toBe(`${status} ${code}`);
}

const give = (by: SessionUser, target: SessionUser, body = {}) =>
	call("POST", `/api/admin/users/${target.id}/trade-bans`, {
		body: { days: 7, reason: REASON, ...body },
		user: by,
	});

async function given(by: SessionUser, target: SessionUser) {
	const res = await give(by, target);
	expect(res.status).toBe(200);
	return (await json<TradeBanGivenResponse>(res)).id;
}

const lift = (by: SessionUser, id: string) =>
	call("POST", `/api/admin/trade-bans/${id}/lift`, {
		body: { reason: "Paid the items back" },
		user: by,
	});

const answer = (by: SessionUser, id: string, accept: boolean) =>
	call("POST", `/api/admin/trade-bans/${id}/appeal`, {
		body: { accept, answer: "We looked at the trade." },
		user: by,
	});

const appeal = (by: SessionUser) =>
	call("POST", "/api/me/trade-ban/appeal", {
		body: { message: APPEAL },
		user: by,
	});

const own = async (by: SessionUser) =>
	json<OwnTradeBanResponse>(
		await call("GET", "/api/me/trade-ban", { user: by })
	);

const listIds = async (list: string) =>
	(
		await json<TradeBanListResponse>(
			await call("GET", `/api/admin/trade-bans?list=${list}`, {
				user: staff.mod,
			})
		)
	).items.map((row) => row.id);

const onPlayer = async (by: SessionUser, target: SessionUser) =>
	json<TradeBansResponse>(
		await call("GET", `/api/admin/users/${target.id}/trade-bans`, { user: by })
	);

describe("giving a trade ban", () => {
	test("staff give one below their own role, with a reason and a length", async () => {
		const player = await makeUser("user");
		await refused(await give(player, player), 403, "FORBIDDEN");
		await refused(await give(staff.mod, staff.mod), 400, "CANNOT_MODIFY_SELF");
		expect((await give(staff.mod, staff.admin)).status).toBe(403);
		for (const body of [{ days: 0 }, { days: 3651 }, { reason: "x" }]) {
			// biome-ignore lint/performance/noAwaitInLoops: one refusal at a time
			expect((await give(staff.mod, player, body)).status).toBe(400);
		}
		expect((await onPlayer(staff.mod, player)).canGive).toBe(true);
		const id = await given(staff.mod, player);
		await refused(await give(staff.admin, player), 409, "ALREADY_TRADE_BANNED");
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
		expect(await listIds("active")).toContain(id);
	});

	test("the player still signs in, and reads the ban without a staff name", async () => {
		const player = await makeUser("user");
		expect(await own(player)).toEqual({ ban: null, canAppeal: false });
		await given(staff.mod, player);
		const mine = await own(player);
		expect(mine.canAppeal).toBe(true);
		expect(mine.ban).toMatchObject({ appeal: null, reason: REASON });
		expect(JSON.stringify(mine)).not.toContain(staff.mod.id);
		const note = await NotificationModel.findOne({
			recipientId: player.id,
			type: "trade-ban.given",
		}).lean();
		expect(note?.payload).toMatchObject({ href: "/trade-ban" });
	});
});

describe("lifting and appeals", () => {
	test("whoever gave it or an admin lifts it, once", async () => {
		const player = await makeUser("user");
		const otherMod = await makeUser("mod");
		const id = await given(staff.mod, player);
		await refused(await lift(otherMod, id), 403, "FORBIDDEN");
		expect((await lift(staff.admin, id)).status).toBe(200);
		await refused(await lift(staff.mod, id), 409, "TRADE_BAN_ENDED");
		expect(await own(player)).toEqual({ ban: null, canAppeal: false });
		expect(await listIds("ended")).toContain(id);
		const logs = await ServerLogModel.find({ message: LIFTED }).lean();
		expect(logs.some((l) => l.message.includes(player.steamId))).toBe(true);
	});

	test("one appeal per ban: it waits for staff, and a decline keeps the ban", async () => {
		const player = await makeUser("user");
		await refused(await appeal(player), 404, "NO_TRADE_BAN");
		const id = await given(staff.mod, player);
		await refused(await answer(staff.mod, id, false), 409, "NO_OPEN_APPEAL");
		expect((await appeal(player)).status).toBe(200);
		await refused(await appeal(player), 409, "APPEAL_SENT");
		expect(await listIds("appeals")).toContain(id);
		const queues = await json<{ tradeBanAppeals: number }>(
			await call("GET", "/api/admin/queues", { user: staff.mod })
		);
		expect(queues.tradeBanAppeals).toBe(1);
		expect((await answer(staff.mod, id, false)).status).toBe(200);
		expect(await listIds("appeals")).not.toContain(id);
		const mine = await own(player);
		expect(mine.canAppeal).toBe(false);
		expect(mine.ban?.appeal).toMatchObject({
			answer: "We looked at the trade.",
			status: "declined",
		});
		await refused(await appeal(player), 409, "APPEAL_SENT");
	});

	test("accepting lifts the ban, and lifting counts as accepting", async () => {
		const player = await makeUser("user");
		const first = await given(staff.mod, player);
		await appeal(player);
		expect((await answer(staff.admin, first, true)).status).toBe(200);
		expect((await own(player)).ban).toBeNull();
		const second = await given(staff.mod, player);
		await appeal(player);
		expect((await lift(staff.mod, second)).status).toBe(200);
		const rows = (await onPlayer(staff.mod, player)).items;
		expect(rows.map((row) => row.appeal?.status)).toEqual([
			"accepted",
			"accepted",
		]);
		expect(rows.every((row) => row.liftedAt !== null)).toBe(true);
	});
});

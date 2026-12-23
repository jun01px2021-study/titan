// The download link of a data export (/api/core/account/export): it works for
// its owner until it expires and needs a fresh sign-in, and asking again gives
// the same link back instead of the "one export" limit (#1721).
import { afterAll, beforeAll, expect, test } from "bun:test";

import { clearTestDatabase, resetTestDatabase } from "../../testing/db";
import {
	type SessionUser,
	sessionUserFactory,
} from "../../testing/session-users";
import { loadTestApp } from "../../testing/test-app";

const { app, authEnv } = await loadTestApp();
const { AccountExportModel, mongoose, SessionModel } = await import("@hype/db");

const makeUser = sessionUserFactory(authEnv, {
	steamIdBase: 76_561_198_621_000_000n,
});

const oid = (id: string) => new mongoose.Types.ObjectId(id);

interface Link {
	expiresAt: string;
	id: string;
	url: string;
}

const request = (user: SessionUser, method: string, path: string) =>
	Promise.resolve(
		app.request(path, {
			headers: { cookie: user.cookie, origin: authEnv.origin },
			method,
		})
	);
const askExport = (user: SessionUser) =>
	request(user, "POST", "/api/core/account/export");
const linkOf = async (res: Response) => (await res.json()) as Link;

const errorCode = async (res: Response) =>
	((await res.json()) as { error?: { code?: string } }).error?.code;

const leaveTime = (id: string, ms: number) =>
	AccountExportModel.updateOne(
		{ _id: oid(id) },
		{ $set: { expiresAt: new Date(Date.now() + ms) } }
	);

/** Make every session of `user` older than the fresh sign-in window. */
const ageSessions = (user: SessionUser) =>
	SessionModel.collection.updateMany(
		{ userId: { $in: [oid(user.id), user.id] } },
		{ $set: { createdAt: new Date(Date.now() - 60 * 60_000) } }
	);

beforeAll(async () => {
	await resetTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

test("a link works only for its owner and only until it expires", async () => {
	const user = await makeUser("user");
	const other = await makeUser("user");
	const link = await linkOf(await askExport(user));
	const stolen = await request(other, "GET", link.url);
	expect(stolen.status).toBe(404);
	expect(await errorCode(stolen)).toBe("EXPORT_EXPIRED");

	await leaveTime(link.id, -1000);
	const late = await request(user, "GET", link.url);
	expect(late.status).toBe(404);
	expect(await errorCode(late)).toBe("EXPORT_EXPIRED");
});

test("the download needs a fresh sign-in too", async () => {
	const user = await makeUser("user");
	const link = await linkOf(await askExport(user));
	await ageSessions(user);
	const res = await request(user, "GET", link.url);
	expect(res.status).toBe(403);
	expect(await errorCode(res)).toBe("REAUTH_REQUIRED");
});

test("asking again gives the same link back, also after a download", async () => {
	const user = await makeUser("user");
	const first = await askExport(user);
	expect(first.status).toBe(201);
	const link = await linkOf(first);

	const second = await askExport(user);
	expect(second.status).toBe(200);
	expect(await linkOf(second)).toEqual(link);

	expect((await request(user, "GET", link.url)).status).toBe(200);
	const third = await askExport(user);
	expect(third.status).toBe(200);
	expect((await linkOf(third)).id).toBe(link.id);
	expect(
		await AccountExportModel.countDocuments({ userId: oid(user.id) })
	).toBe(1);
});

test("another player's link is never given back", async () => {
	const user = await makeUser("user");
	const other = await makeUser("user");
	const mine = await linkOf(await askExport(user));
	const theirs = await askExport(other);
	expect(theirs.status).toBe(201);
	expect((await linkOf(theirs)).id).not.toBe(mine.id);
});

test("giving the link back needs a fresh sign-in", async () => {
	const user = await makeUser("user");
	await askExport(user);
	await ageSessions(user);
	const again = await askExport(user);
	expect(again.status).toBe(403);
	expect(await errorCode(again)).toBe("REAUTH_REQUIRED");
});

test("without a link that still works, one export per window", async () => {
	const user = await makeUser("user");
	const link = await linkOf(await askExport(user));
	for (const left of [-1000, 5000]) {
		// biome-ignore lint/performance/noAwaitInLoops: one case at a time
		await leaveTime(link.id, left);
		const again = await askExport(user);
		expect(again.status).toBe(429);
	}
});

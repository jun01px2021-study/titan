// How far a player has read each channel, across devices (titantf/titan#2155).
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { ChatReadModel, mongoose } from "@hype/db";

import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
const { readsOf, saveReads } = await import("./reads");

setDefaultTimeout(60_000);

const id = () => String(new mongoose.Types.ObjectId());
const NOW = new Date();
const ago = (minutes: number) =>
	new Date(NOW.getTime() - minutes * 60_000).toISOString();

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await resetTestDatabase();
	await ChatReadModel.createCollection();
	await ChatReadModel.syncIndexes();
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

const globalOf = async (user: string) =>
	(await readsOf(user))?.global?.toISOString();

test("a channel read on one device is read on the other, never back in time", async () => {
	const user = id();
	await saveReads(user, [{ channel: "global", readAt: ago(5) }], NOW);
	expect(await globalOf(user)).toBe(ago(5));
	await saveReads(user, [{ channel: "global", readAt: ago(9) }], NOW);
	expect(await globalOf(user)).toBe(ago(5));
	await saveReads(user, [{ channel: "global", readAt: ago(1) }], NOW);
	expect(await globalOf(user)).toBe(ago(1));
	expect(await ChatReadModel.countDocuments()).toBe(1);
	expect(await readsOf(id())).toEqual({});
});

test("a clock that is ahead does not mark later lines as read", async () => {
	const user = id();
	await saveReads(user, [{ channel: "global", readAt: ago(-60) }], NOW);
	expect(await globalOf(user)).toBe(NOW.toISOString());
});

test("two devices that save at once end at the later time", async () => {
	const user = id();
	await Promise.all(
		[4, 2, 3].map((minutes) =>
			saveReads(user, [{ channel: "global", readAt: ago(minutes) }], NOW)
		)
	);
	expect(await globalOf(user)).toBe(ago(2));
	expect(await readsOf(user, "10.0.0.1:27015")).toEqual({});
});

test("nobody signed in has no marks", async () => {
	expect(await readsOf(undefined)).toBeUndefined();
});

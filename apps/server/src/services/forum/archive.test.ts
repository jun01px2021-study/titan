// Forum archive (#451) against the local replica set (throwaway db).
// Run: cd apps/server && bun test src/services/forum/archive.test.ts
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
	createDb,
	ForumThreadModel,
	mongoose,
	ProfileModel,
	UserModel,
} from "@hype/db";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";
import { autoArchiveThreads } from "./archive";
import { createComment } from "./comments";
import { getThreadDetail } from "./detail";
import { listThreads } from "./feeds";
import { forumSettingsView, saveForumSettings } from "./settings";
import type { Viewer } from "./shared";
import { staffUpdateThread } from "./staff-actions";
import { createThread, editThread } from "./threads";

let seq = 0;
async function makeUser(
	role = "user"
): Promise<Viewer & { steamId: string; name: string }> {
	seq += 1;
	const steamId = String(76_561_198_100_000_000n + BigInt(seq));
	const name = `archiver${seq}`;
	const userId = new mongoose.Types.ObjectId();
	await UserModel.create({
		_id: userId,
		email: `${steamId}@steam.invalid`,
		name,
		role,
		steamId,
	});
	await ProfileModel.create({ name, steamId, userId });
	return { id: String(userId), name, role, steamId };
}

const ids = (items: { id: string }[]) => items.map((t) => t.id);

beforeAll(async () => {
	await createDb({ DATABASE_URL: SERVER_TEST_DB_URL, NODE_ENV: "test" });
	await resetTestDatabase();
}, 60_000);

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("forum archive", () => {
	test("staff archive: off the main feeds, in Archive and search, read-only", async () => {
		const author = await makeUser();
		const mod = await makeUser("admin");
		const { id } = await createThread(author, {
			message: "an old discussion about payload maps",
			tagIds: [],
			title: "Archivable payload thread",
		});
		const row = await staffUpdateThread(
			{ id: mod.id, name: mod.name, role: "admin", steamId: mod.steamId },
			id,
			{ archived: true }
		);
		expect(row.archivedAt).not.toBeNull();

		expect(ids((await listThreads({ feed: "new" })).items)).not.toContain(id);
		expect(ids((await listThreads({ feed: "recent" })).items)).not.toContain(
			id
		);
		const archive = await listThreads({ feed: "archive" });
		expect(ids(archive.items)).toContain(id);
		expect(archive.items.find((t) => t.id === id)?.archived).toBe(true);
		const found = await listThreads({ feed: "search", q: "Archivable" });
		expect(ids(found.items)).toContain(id);

		await expect(
			createComment(author, id, { content: "still here?" })
		).rejects.toMatchObject({ code: "THREAD_ARCHIVED" });
		await expect(
			editThread(author, id, { message: "new", tagIds: [], title: "new" })
		).rejects.toMatchObject({ code: "THREAD_ARCHIVED" });
		const detail = await getThreadDetail(id, author);
		expect(detail.viewer.canComment).toBe(false);
		expect(detail.viewer.canEdit).toBe(false);

		await staffUpdateThread(
			{ id: mod.id, name: mod.name, role: "admin", steamId: mod.steamId },
			id,
			{ archived: false }
		);
		expect(ids((await listThreads({ feed: "new" })).items)).toContain(id);
		await createComment(author, id, { content: "back again" });
	});

	test("auto-archive takes idle unpinned threads only", async () => {
		const author = await makeUser();
		const admin = await makeUser("admin");
		const idle = await createThread(author, {
			message: "m",
			tagIds: [],
			title: "idle",
		});
		const fresh = await createThread(author, {
			message: "m",
			tagIds: [],
			title: "fresh",
		});
		const pinned = await createThread(admin, {
			message: "m",
			pinned: true,
			tagIds: [],
			title: "pinned idle",
		});
		const old = new Date(Date.now() - 120 * 86_400_000);
		await ForumThreadModel.updateMany(
			{ _id: { $in: [idle.id, pinned.id] } },
			{ $set: { lastActivityAt: old } }
		);
		const res = await autoArchiveThreads(undefined, new Date(), 90);
		expect(res.archived).toBeGreaterThanOrEqual(1);
		const archivedOf = async (id: string) =>
			Boolean((await ForumThreadModel.findById(id).lean())?.archivedAt);
		expect(await archivedOf(idle.id)).toBe(true);
		expect(await archivedOf(fresh.id)).toBe(false);
		expect(await archivedOf(pinned.id)).toBe(false);
		// Idempotent: a second run archives nothing new.
		expect((await autoArchiveThreads(undefined, new Date(), 90)).archived).toBe(
			0
		);
	});

	test("the age is what staff set, and a thread they bring back stays", async () => {
		const author = await makeUser();
		const admin = await makeUser("admin");
		const actor = {
			id: admin.id,
			name: admin.name,
			role: "admin",
			steamId: admin.steamId,
		} as const;
		const { id } = await createThread(author, {
			message: "m",
			tagIds: [],
			title: "forty days quiet",
		});
		await ForumThreadModel.updateOne(
			{ _id: id },
			{ $set: { lastActivityAt: new Date(Date.now() - 40 * 86_400_000) } }
		);
		const archived = async () =>
			Boolean((await ForumThreadModel.findById(id).lean())?.archivedAt);

		expect((await forumSettingsView()).archiveDays).toBe(90);
		await autoArchiveThreads();
		expect(await archived()).toBe(false);

		await saveForumSettings(actor, { archiveDays: 0, reason: "off" });
		expect((await autoArchiveThreads()).cutoff).toBeNull();

		await saveForumSettings(actor, { archiveDays: 30, reason: "shorter" });
		await autoArchiveThreads();
		expect(await archived()).toBe(true);

		await staffUpdateThread(actor, id, { archived: false });
		await autoArchiveThreads();
		expect(await archived()).toBe(false);
	});
});

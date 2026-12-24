// Favourite servers and the alert when one starts to fill.
import { beforeEach, describe, expect, spyOn, test } from "bun:test";

import { call, errorCode, makeUser, registerPushSuite } from "./push.fixtures";

const { MAX_FAVORITE_SERVERS } = await import("@hype/contracts/push");
const { FavoriteServerModel, GameServerModel, mongoose, NotificationModel } =
	await import("@hype/db");
const { runSeedingAlerts, SEEDING_ALERT_DEBOUNCE_MS } = await import(
	"./alerts"
);
const { seedLive } = await import("../servers/live-state/testing");

registerPushSuite();

/* ------------------------------ seeding alerts ---------------------------- */

describe("seeding alerts for favourite servers", () => {
	let address = 0;
	async function seedingServer(
		players: number,
		bots = 0,
		{ locked = false, map = "pl_upward", steamIds = [] as string[] } = {}
	) {
		address += 1;
		const server = await GameServerModel.create({
			address: `10.0.0.${address}:27015`,
		});
		const playerList = steamIds.map((steamId) => ({
			class: 1,
			sessionTime: 60,
			steamId,
			team: 2,
		}));
		const state = { bots, hostname: "Titan.TF | Payload #1", locked, map };
		const live = (at = new Date()) =>
			seedLive(server._id, { ...state, playerList, players, slots: 24 }, at);
		await live();
		return { live, server };
	}

	beforeEach(async () => {
		await FavoriteServerModel.deleteMany({});
	});

	test("favourite routes: PUT explicit state, GET list", async () => {
		const user = await makeUser();
		const { server } = await seedingServer(3);
		const id = String(server._id);
		const put = await call("PUT", `/api/servers/${id}/favorite`, user, {
			favorited: true,
		});
		expect(put.status).toBe(200);
		expect(await put.json()).toEqual({
			favorited: true,
			seedingAlerts: true,
			serverId: id,
		});
		const off = await call("PUT", `/api/servers/${id}/favorite`, user, {
			favorited: true,
			seedingAlerts: false,
		});
		expect(
			((await off.json()) as { seedingAlerts: boolean }).seedingAlerts
		).toBe(false);
		const list = await call("GET", "/api/servers/favorites", user);
		const { items } = (await list.json()) as {
			items: { serverId: string; live: { players: number } | null }[];
		};
		expect(items).toHaveLength(1);
		expect(items[0]?.serverId).toBe(id);
		expect(items[0]?.live?.players).toBe(3);
		const missing = await call(
			"PUT",
			`/api/servers/${new mongoose.Types.ObjectId().toHexString()}/favorite`,
			user,
			{ favorited: true }
		);
		expect(missing.status).toBe(404);
		expect(await errorCode(missing)).toBe("NOT_FOUND");
		const removed = await call("PUT", `/api/servers/${id}/favorite`, user, {
			favorited: false,
		});
		expect(((await removed.json()) as { favorited: boolean }).favorited).toBe(
			false
		);
		expect(await FavoriteServerModel.countDocuments({ userId: user.id })).toBe(
			0
		);
	});

	test("alerts once per (user, server) within the debounce window", async () => {
		const [fan, playing, muted] = [
			await makeUser(),
			await makeUser(),
			await makeUser(),
		];
		// More bots than people: the live count is people only (#1526).
		const { live, server } = await seedingServer(3, 5, {
			steamIds: [playing.steamId],
		});
		await FavoriteServerModel.insertMany([
			{ serverId: server._id, userId: fan.id },
			{ serverId: server._id, userId: playing.id },
			{ seedingAlerts: false, serverId: server._id, userId: muted.id },
		]);
		const now = new Date();
		const first = await runSeedingAlerts({ now });
		expect(first.notified).toBe(1);
		const notes = await NotificationModel.find({
			type: "server.seeding",
		}).lean();
		expect(notes.map((n) => String(n.recipientId))).toEqual([fan.id]);
		expect((notes[0]?.payload as { href?: string } | undefined)?.href).toBe(
			`/servers/${String(server._id)}`
		);
		expect(notes[0]?.title).toBe("Payload #1 is seeding");

		const second = await runSeedingAlerts({
			now: new Date(now.getTime() + 60_000),
		});
		expect(second.notified).toBe(0);
		// The server must still be live at the later time.
		const laterAt = new Date(
			now.getTime() + SEEDING_ALERT_DEBOUNCE_MS + 60_000
		);
		await live(laterAt);
		const later = await runSeedingAlerts({ now: laterAt });
		expect(later.notified).toBe(1);
	});

	test("hidden servers cannot be favourited and are left out of the list", async () => {
		const user = await makeUser();
		const { server } = await seedingServer(3);
		await FavoriteServerModel.create({ serverId: server._id, userId: user.id });
		await GameServerModel.updateOne(
			{ _id: server._id },
			{ $set: { enabled: false } }
		);
		const put = await call(
			"PUT",
			`/api/servers/${String(server._id)}/favorite`,
			user,
			{ favorited: true }
		);
		expect(put.status).toBe(404);
		const list = await call("GET", "/api/servers/favorites", user);
		expect(await list.json()).toEqual({ items: [], nextCursor: null });
	});

	test("concurrent favourites never exceed the limit", async () => {
		const user = await makeUser();
		const filler = Array.from({ length: MAX_FAVORITE_SERVERS - 1 }, () => ({
			serverId: new mongoose.Types.ObjectId(),
			userId: user.id,
		}));
		await FavoriteServerModel.insertMany(filler);
		const [a, b, c] = [
			await seedingServer(3),
			await seedingServer(3),
			await seedingServer(3),
		];
		const results = await Promise.all(
			[a, b, c].map(({ server }) =>
				call("PUT", `/api/servers/${String(server._id)}/favorite`, user, {
					favorited: true,
				})
			)
		);
		expect(results.some((r) => r.status === 409)).toBe(true);
		expect(
			await FavoriteServerModel.countDocuments({ userId: user.id })
		).toBeLessThanOrEqual(MAX_FAVORITE_SERVERS);
	});

	test("one alert per user per burst, not one per seeding favourite on later runs", async () => {
		const fan = await makeUser();
		const [one, two] = [await seedingServer(3), await seedingServer(4)];
		await FavoriteServerModel.insertMany([
			{ serverId: one.server._id, userId: fan.id },
			{ serverId: two.server._id, userId: fan.id },
		]);
		const now = new Date();
		const first = await runSeedingAlerts({ now });
		const second = await runSeedingAlerts({
			now: new Date(now.getTime() + 2 * 60_000),
		});
		expect(first.notified + second.notified).toBe(1);
		expect(
			await NotificationModel.countDocuments({
				recipientId: fan.id,
				type: "server.seeding",
			})
		).toBe(1);
	});

	test("a failed insert releases the debounce claim", async () => {
		const fan = await makeUser();
		const { server } = await seedingServer(3);
		await FavoriteServerModel.create({ serverId: server._id, userId: fan.id });
		const spy = spyOn(NotificationModel, "insertMany").mockImplementationOnce(
			() => Promise.reject(new Error("insert failed")) as never
		);
		try {
			await expect(runSeedingAlerts()).rejects.toThrow("insert failed");
		} finally {
			spy.mockRestore();
		}
		const row = await FavoriteServerModel.findOne({ userId: fan.id }).lean();
		expect(row?.lastAlertAt ?? null).toBeNull();
		const retry = await runSeedingAlerts();
		expect(retry.notified).toBe(1);
	});

	test("no alert when empty, full or locked", async () => {
		const user = await makeUser();
		const servers = await Promise.all([
			seedingServer(1, 0),
			seedingServer(12, 0),
			seedingServer(3, 0, { locked: true }),
		]);
		await FavoriteServerModel.insertMany(
			servers.map(({ server }) => ({ serverId: server._id, userId: user.id }))
		);
		const stats = await runSeedingAlerts();
		expect(stats).toEqual({ notified: 0, servers: 0 });
	});
});

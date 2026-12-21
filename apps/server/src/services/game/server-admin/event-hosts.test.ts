// The `eventhosts` server section (#836): the host of an approved event shows
// as Event host only while it runs, only on the server set for it. Addresses
// are from the documentation range 203.0.113.0/24.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	test,
} from "bun:test";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const { EventModel, GameServerModel, mongoose, ProfileModel } = await import(
	"@hype/db"
);
const { eventAddressesOf, eventHostsOf } = await import("./event-hosts");

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = new Date("2026-12-21T12:00:00Z");
const at = (ms: number) => new Date(NOW.getTime() + ms);
const unix = (d: Date) => Math.floor(d.getTime() / 1000);

const SERVER = { address: "203.0.113.5:27015" };
const SHARED = { address: "203.0.113.9:27015" };
const HOST = "76561198000000001";
const OTHER = "76561198000000002";

const server = (address: string) =>
	GameServerModel.collection.insertOne({
		address,
		createdAt: new Date(),
		updatedAt: new Date(),
	});

/** An approved event hosted by `steamId` on `SERVER`, running now. */
async function event(steamId: string, fields: Record<string, unknown> = {}) {
	const _id = new mongoose.Types.ObjectId();
	await EventModel.collection.insertOne({
		_id,
		deleted: false,
		endAt: at(HOUR),
		hostId: new mongoose.Types.ObjectId(),
		hostSteamId: steamId,
		pending: false,
		serverIp: SERVER.address,
		startAt: at(-HOUR),
		title: `Event ${String(_id)}`,
		...fields,
	});
	return String(_id);
}

const steamIds = async (address = SERVER) =>
	(await eventHostsOf(address, NOW)).map((h) => h.steamId);

beforeAll(async () => {
	await mongoose.connect(SERVER_TEST_DB_URL);
	await resetTestDatabase();
}, 120_000);

beforeEach(async () => {
	await clearTestDatabase();
	await server(SERVER.address);
	await server(SHARED.address);
	await server("203.0.113.9:27016");
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

describe("eventhosts section", () => {
	test("an event names this server by host:port, or a bare host it alone has", async () => {
		expect((await eventAddressesOf(SERVER)).sort()).toEqual([
			"203.0.113.5",
			"203.0.113.5:27015",
		]);
		expect(await eventAddressesOf(SHARED)).toEqual(["203.0.113.9:27015"]);
	});

	test("a running event lists its host with its start and end", async () => {
		const id = await event(HOST);
		expect(await eventHostsOf(SERVER, NOW)).toEqual([
			{
				endAt: unix(at(HOUR)),
				eventId: id,
				startAt: unix(at(-HOUR)),
				steamId: HOST,
			},
		]);
	});

	test("only approved events with a host, on this server, running or about to", async () => {
		await event(HOST, { serverIp: "203.0.113.5" });
		await event(OTHER, { endAt: at(2 * HOUR), startAt: at(10 * 60_000) });
		await event(OTHER, { pending: true });
		await event(OTHER, { deleted: true });
		await event(OTHER, { serverIp: SHARED.address });
		await event(OTHER, { endAt: at(-1) });
		await event(OTHER, { endAt: at(3 * HOUR), startAt: at(HOUR) });
		await event(OTHER, { endAt: null });
		await event(OTHER, { hostId: null });
		// A bare host two servers share names neither of them.
		await event(OTHER, { serverIp: "203.0.113.9" });
		expect(await steamIds()).toEqual([HOST, OTHER]);
		expect(await steamIds(SHARED)).toEqual([OTHER]);
	});

	test("an all-day event runs 24 hours from its start", async () => {
		await event(HOST, { endAt: at(-HOUR), startAt: at(-HOUR) });
		await event(OTHER, { endAt: at(-DAY - 1), startAt: at(-DAY - 1) });
		expect(await steamIds()).toEqual([HOST]);
	});

	test("a host without a stored SteamID is read from their profile", async () => {
		const hostId = new mongoose.Types.ObjectId();
		await ProfileModel.collection.insertOne({ steamId: HOST, userId: hostId });
		await event("", { hostId, hostSteamId: null });
		await event("", { hostSteamId: "not-a-steamid" });
		expect(await steamIds()).toEqual([HOST]);
	});
});

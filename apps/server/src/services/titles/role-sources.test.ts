// Event host and Sponsor titles (#945, #836): they follow the role like the
// other role titles. A host of an approved event that ended on a titan server
// gets Event host; the owner of a live sponsorship gets Sponsor. Each comes
// with one notice, is never equipped, and goes when the role does.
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
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";

const {
	EventModel,
	GameServerModel,
	LoadoutSlotModel,
	mongoose,
	NotificationModel,
	SponsoredServerModel,
	StartupOrderModel,
} = await import("@hype/db");
await import("../../services");
const { activeTitleKeys, ensureGrant, ensureTitleDefinition } = await import(
	"./grants"
);
const { registryAddresses, sponsorIds } = await import("./role-sources");
const { runRoleTitleSync } = await import("./role-sync");
const { makePlayer, makePlayers } = await import("./testing");

type Player = Awaited<ReturnType<typeof makePlayer>>;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(Date.now() - ms);
const ahead = (ms: number) => new Date(Date.now() + ms);

const server = (address: string) =>
	GameServerModel.collection.insertOne({
		address,
		createdAt: new Date(),
		updatedAt: new Date(),
	});

let events = 0;

/** An event `host` ran: approved, on `serverIp`, ended an hour ago. */
function hosted(host: Player, fields: Record<string, unknown> = {}) {
	events += 1;
	return EventModel.collection.insertOne({
		deleted: false,
		endAt: ago(HOUR),
		hostId: host.userId,
		pending: false,
		serverIp: "203.0.113.5:27015",
		startAt: ago(3 * HOUR),
		title: `Event ${events}`,
		...fields,
	});
}

let orders = 0;

/** A sponsored_servers row of `owner` on a new registry server. */
function sponsored(owner: Player, fields: Record<string, unknown> = {}) {
	return SponsoredServerModel.collection.insertOne({
		active: true,
		gameServerId: new mongoose.Types.ObjectId(),
		paidUntil: null,
		plan: "Monthly",
		source: "adopted",
		startedAt: ago(DAY),
		steamId: owner.steamId,
		userId: owner.userId,
		...fields,
	});
}

/** A startup order of `owner`; `number` is unique, like the real ones. */
async function order(owner: Player, status: string) {
	const _id = new mongoose.Types.ObjectId();
	orders += 1;
	await StartupOrderModel.collection.insertOne({
		_id,
		ip: `198.51.100.${orders}:27015`,
		nextPaymentAt: ahead(10 * DAY),
		number: orders,
		plan: "Monthly",
		startedAt: ago(DAY),
		status,
		steamId: owner.steamId,
		userId: owner.userId,
	});
	return _id;
}

const ids = (list: { toString: () => string }[]) => list.map(String).sort();
const keysOf = (player: Player) => activeTitleKeys(player.userId);
const notices = (player: Player) =>
	NotificationModel.countDocuments({
		recipientId: player.userId,
		type: "title.granted",
	});

beforeAll(async () => {
	await resetTestDatabase();
}, 120_000);

beforeEach(async () => {
	await clearTestDatabase();
	await server("203.0.113.5:27015");
	await server("203.0.113.9:27015");
	await server("203.0.113.9:27016");
});

afterAll(async () => {
	await clearTestDatabase();
});

describe("event hosts", () => {
	test("a registry address, or a bare host only one server has", async () => {
		expect((await registryAddresses()).sort()).toEqual([
			"203.0.113.5",
			"203.0.113.5:27015",
			"203.0.113.9:27015",
			"203.0.113.9:27016",
		]);
	});

	test("Event host is no title: every grant of it is taken back (#836)", async () => {
		await runRoleTitleSync();
		await ensureTitleDefinition({
			color: "7DB4E6",
			key: "event.host",
			text: "Event host",
		});
		const [past, staffGiven, running] = await makePlayers(3);
		await hosted(past);
		await hosted(running, { endAt: ahead(HOUR), startAt: ago(HOUR) });
		for (const [player, source] of [
			[past, "role-sync"],
			[staffGiven, "staff"],
			[running, "season"],
		] as const) {
			// biome-ignore lint/performance/noAwaitInLoops: three grants
			await ensureGrant({ key: "event.host", source, userId: player.userId });
		}

		expect(await runRoleTitleSync()).toMatchObject({ granted: 0, revoked: 3 });
		for (const player of [past, staffGiven, running]) {
			// biome-ignore lint/performance/noAwaitInLoops: three players
			expect(await keysOf(player)).toEqual([]);
		}
		expect(await runRoleTitleSync()).toMatchObject({ granted: 0, revoked: 0 });
		expect(await LoadoutSlotModel.countDocuments({})).toBe(0);
	});
});

describe("sponsors", () => {
	test("a live sponsorship counts, as the server perks read it", async () => {
		const [adopted, lapsed, open, paid, cancelled, removed] =
			await makePlayers(6);
		await sponsored(adopted);
		await sponsored(lapsed, { paidUntil: ago(HOUR) });
		await sponsored(open, { paidUntil: ahead(DAY) });
		await sponsored(paid, {
			orderId: await order(paid, "active"),
			source: "order",
		});
		await sponsored(cancelled, {
			orderId: await order(cancelled, "cancelled"),
			source: "order",
		});
		await sponsored(removed, { active: false, endedAt: ago(HOUR) });
		// Two servers, one title.
		await sponsored(adopted);

		expect(ids(await sponsorIds(new Date()))).toEqual(
			ids([adopted.userId, open.userId, paid.userId])
		);
	});

	test("the title comes with one notice and goes when the sponsorship ends", async () => {
		await runRoleTitleSync();
		const owner = await makePlayer();
		await sponsored(owner);

		expect(await runRoleTitleSync()).toMatchObject({ granted: 1 });
		expect(await keysOf(owner)).toEqual(["sponsor"]);
		expect(await notices(owner)).toBe(1);
		expect(await LoadoutSlotModel.countDocuments({})).toBe(0);

		await SponsoredServerModel.updateMany(
			{ userId: owner.userId },
			{ $set: { active: false, endedAt: new Date() } }
		);
		expect(await runRoleTitleSync()).toMatchObject({ revoked: 1 });
		expect(await keysOf(owner)).toEqual([]);
		expect(await notices(owner)).toBe(1);
	});
});

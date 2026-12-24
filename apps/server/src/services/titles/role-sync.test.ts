// Role titles (#945): the first sync is a silent, one-time backfill; later
// syncs grant with a notice and take back what a role no longer brings. A
// title is never equipped, and a grant made elsewhere is left alone.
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
	AccountModel,
	LoadoutSlotModel,
	NotificationModel,
	ProfileModel,
	StoreItemModel,
	TitleGrantModel,
	UserModel,
} = await import("@hype/db");
const { withTransaction } = await import("@hype/db/lib/tx");
await import("../../services");
const { extendPlus } = await import("../commerce/plus");
const { activeTitleKeys, ensureGrant } = await import("./grants");
const {
	ensureRoleTitleDefinitions,
	roleTitlesBackfilled,
	runRoleTitleSync,
	staffTitleKey,
	syncRoleTitlesOf,
} = await import("./role-sync");
const { roleTitleSyncsSettled } = await import("./role-sync-soon");
const { ROLE_TITLE_DEFINITIONS } = await import("./role-title-definitions");
const { makePlayer } = await import("./testing");

type Player = Awaited<ReturnType<typeof makePlayer>>;

const DAY = 86_400_000;
const future = () => new Date(Date.now() + 30 * DAY);
const past = () => new Date(Date.now() - DAY);

const staffUser = (player: Player, role: string) =>
	UserModel.collection.insertOne({
		_id: player.userId,
		email: `${player.steamId}@steam.invalid`,
		emailVerified: false,
		name: "staff",
		role,
		steamId: player.steamId,
	} as never);

const githubLink = (player: Player) =>
	AccountModel.collection.insertOne({
		accountId: `gh-${player.steamId}`,
		contributions: [{ commits: 3, repo: "titan" }],
		createdAt: new Date(),
		providerId: "github",
		updatedAt: new Date(),
		userId: player.userId,
	} as never);

const keysOf = async (player: Player) =>
	(await activeTitleKeys(player.userId)).sort();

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
});

afterAll(async () => {
	await clearTestDatabase();
});

describe("definitions", () => {
	test("each fixed title item is made once, as the site shows the role", async () => {
		await ensureRoleTitleDefinitions();
		await ensureRoleTitleDefinitions();
		const items = await StoreItemModel.find(
			{ titleKey: { $type: "string" } },
			{ function: 1, name: 1, price: 1, titleKey: 1 }
		).lean();
		expect(items).toHaveLength(ROLE_TITLE_DEFINITIONS.length);
		const byKey = new Map(items.map((i) => [i.titleKey, i]));
		expect(byKey.get("role.admin")).toMatchObject({
			function: "8A45EE",
			name: "Title: Admin",
			price: 0,
		});
		expect(byKey.get("role.mod")?.name).toBe("Title: Mod");
		expect(byKey.get("plus")?.name).toBe("Title: Titan+");
		expect(byKey.get("contributor")).toMatchObject({
			function: "8CC152",
			name: "Title: Contributor",
		});
		expect(byKey.has("event.host")).toBe(false);
		expect(byKey.get("sponsor")).toMatchObject({
			function: "F2695C",
			name: "Title: Sponsor",
		});
		// The list of community titles starts with six (#192).
		expect(byKey.get("community.map-designer")).toMatchObject({
			function: "9BDD5C",
			name: "Title: Map Designer",
			price: 0,
		});
	});

	test("root and admin wear Admin, mod wears Mod, players nothing", () => {
		expect(staffTitleKey("root")).toBe("role.admin");
		expect(staffTitleKey("admin")).toBe("role.admin");
		expect(staffTitleKey("user,mod")).toBe("role.mod");
		expect(staffTitleKey("user")).toBeNull();
		expect(staffTitleKey(null)).toBeNull();
	});
});

describe("backfill", () => {
	test("grants every held role silently, once, and equips nothing", async () => {
		const admin = await makePlayer();
		await staffUser(admin, "root");
		const mod = await makePlayer({ plusUntil: future() });
		await staffUser(mod, "user,mod");
		const plus = await makePlayer({ plusUntil: future() });
		const lapsed = await makePlayer({ plusUntil: past() });
		const dev = await makePlayer();
		await githubLink(dev);
		const ghost = await makePlayer();
		await ProfileModel.deleteOne({ userId: ghost.userId });
		await staffUser(ghost, "admin");

		expect(await syncRoleTitlesOf(plus.userId)).toBeNull();
		expect(await TitleGrantModel.countDocuments({})).toBe(0);

		const first = await runRoleTitleSync();
		expect(first).toMatchObject({
			backfill: true,
			failed: 0,
			granted: 5,
			revoked: 0,
		});
		expect(await roleTitlesBackfilled()).toBe(true);
		expect(await keysOf(admin)).toEqual(["role.admin"]);
		expect(await keysOf(mod)).toEqual(["plus", "role.mod"]);
		expect(await keysOf(plus)).toEqual(["plus"]);
		expect(await keysOf(lapsed)).toEqual([]);
		expect(await keysOf(dev)).toEqual(["contributor"]);
		expect(await keysOf(ghost)).toEqual([]);
		expect(
			await TitleGrantModel.countDocuments({ source: { $ne: "backfill" } })
		).toBe(0);
		expect(await NotificationModel.countDocuments({})).toBe(0);
		expect(await LoadoutSlotModel.countDocuments({})).toBe(0);

		const second = await runRoleTitleSync();
		expect(second).toMatchObject({ backfill: false, granted: 0, revoked: 0 });
		expect(await TitleGrantModel.countDocuments({})).toBe(5);
	});
});

describe("after the backfill", () => {
	test("a new role is granted with a notice; an ended one is taken back", async () => {
		const mod = await makePlayer();
		await staffUser(mod, "mod");
		const plus = await makePlayer({ plusUntil: future() });
		await runRoleTitleSync();
		expect(await keysOf(mod)).toEqual(["role.mod"]);

		// Promoted: Mod goes, Admin comes, with one notice.
		await UserModel.updateOne({ _id: mod.userId }, { $set: { role: "admin" } });
		const promoted = await syncRoleTitlesOf(mod.userId);
		expect(promoted).toMatchObject({ granted: 1, players: 1, revoked: 1 });
		expect(await keysOf(mod)).toEqual(["role.admin"]);
		expect(await notices(mod)).toBe(1);

		// Titan+ ran out without an event: the job takes the title back.
		await ProfileModel.updateOne(
			{ userId: plus.userId },
			{ $set: { plusUntil: past() } }
		);
		expect(await runRoleTitleSync()).toMatchObject({ revoked: 1 });
		expect(await keysOf(plus)).toEqual([]);
		expect(await notices(plus)).toBe(0);
		expect(await LoadoutSlotModel.countDocuments({})).toBe(0);
	});

	test("a grant made elsewhere is not taken back", async () => {
		await runRoleTitleSync();
		const player = await makePlayer();
		await ensureGrant({ key: "plus", source: "staff", userId: player.userId });
		expect(await runRoleTitleSync()).toMatchObject({ revoked: 0 });
		expect(await keysOf(player)).toEqual(["plus"]);
	});

	test("Titan+ bought in a transaction brings the title once it commits", async () => {
		await runRoleTitleSync();
		const player = await makePlayer();
		await withTransaction(async (session) => {
			await extendPlus(player.userId, 30 * DAY, session);
			expect(
				await TitleGrantModel.countDocuments({ userId: player.userId })
			).toBe(0);
		});
		await roleTitleSyncsSettled();
		expect(await keysOf(player)).toEqual(["plus"]);
		expect(await notices(player)).toBe(1);
		const grant = await TitleGrantModel.findOne({
			userId: player.userId,
		}).lean();
		expect(grant?.source).toBe("role-sync");
	});
});

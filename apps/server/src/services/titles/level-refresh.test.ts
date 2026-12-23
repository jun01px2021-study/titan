// A shown level that changes (#1678) reaches the site and the game server of a
// connected player by itself: the job sees every counted level that changed,
// and a role change tells only players who show a level.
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
import type { TestPlayer } from "./testing";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
process.env.GAME_REV_WATCHER = "false";

const { GamePlayerRevModel, InventoryItemModel, RoleLevelModel } = await import(
	"@hype/db"
);
await import("../../services");
const { getRevs } = await import("../game/core/revs");
const { equipItem } = await import("../inventory");
const { clearEquippedTitleCache, loadEquippedTitleCache, wornTitleOf } =
	await import("./equipped");
const { ensureGrant, ensureTitleDefinition } = await import("./grants");
const { refreshChangedLevels, refreshShownLevel } = await import(
	"./level-refresh"
);
const { makePlayer } = await import("./testing");

const TITLE_SLOT = 77;

beforeAll(async () => {
	await resetTestDatabase();
}, 120_000);

beforeEach(async () => {
	await clearTestDatabase();
	clearEquippedTitleCache();
	// Forgets what an earlier test showed.
	await refreshChangedLevels();
});

afterAll(async () => {
	await clearTestDatabase();
});

const setLevel = (userId: TestPlayer["userId"], level: number) =>
	RoleLevelModel.updateOne(
		{ role: "hero", userId },
		{ $set: { level, reason: "Test", setAt: new Date(), setBy: userId } },
		{ upsert: true }
	);

/** A player of Hero level 1 who wears the Hero title, with `styles` on. */
async function hero(styles: string[]) {
	await ensureTitleDefinition({ color: "#4fe3d0", key: "hero", text: "Hero" });
	const player = await makePlayer();
	await ensureGrant({
		key: "hero",
		silent: true,
		source: "test",
		userId: player.id,
	});
	const copy = await InventoryItemModel.findOneAndUpdate(
		{ userId: player.userId },
		{ $set: { styles } }
	).lean();
	if (!copy) {
		throw new Error("the grant made no copy");
	}
	await setLevel(player.userId, 1);
	await equipItem(
		{ steamId: player.steamId, userId: player.userId },
		String(copy._id),
		0,
		TITLE_SLOT
	);
	await GamePlayerRevModel.deleteMany({});
	return player;
}

/** Whether the game was told to read the player's profile again. */
const told = async (steamId: string) =>
	Boolean((await getRevs([steamId]))[steamId]?.profile);

describe("refreshChangedLevels", () => {
	test("tells the site and the game once per change", async () => {
		const player = await hero(["level"]);
		expect(await refreshChangedLevels()).toBe(1);
		expect(await told(player.steamId)).toBe(true);
		await loadEquippedTitleCache();
		expect(wornTitleOf(player.id)?.level).toBe(1);

		await GamePlayerRevModel.deleteMany({});
		expect(await refreshChangedLevels()).toBe(0);
		expect(await told(player.steamId)).toBe(false);

		await setLevel(player.userId, 2);
		expect(await refreshChangedLevels()).toBe(1);
		expect(await told(player.steamId)).toBe(true);
		await loadEquippedTitleCache();
		expect(wornTitleOf(player.id)?.level).toBe(2);
	});

	test("a hidden level tells nobody", async () => {
		const player = await hero([]);
		expect(await refreshChangedLevels()).toBe(0);
		expect(await told(player.steamId)).toBe(false);
	});
});

describe("refreshShownLevel", () => {
	test("a role change reaches only a player who shows a level", async () => {
		const shown = await hero(["level"]);
		await refreshShownLevel(shown.id);
		expect(await told(shown.steamId)).toBe(true);

		const hidden = await hero([]);
		await refreshShownLevel(hidden.id);
		expect(await told(hidden.steamId)).toBe(false);
	});
});

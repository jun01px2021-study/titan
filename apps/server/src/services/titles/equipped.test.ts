// The worn title (#945): only the item in the Title slot of the active
// preset counts, the player must still own a copy, an empty slot is None, and
// the in-memory copy for the site follows a change once it is forgotten. The
// styles of the worn copy (#1678) are part of the title, here and in the game.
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

const {
	InventoryItemModel,
	LoadoutSlotModel,
	ProfileModel,
	RoleLevelModel,
	StoreItemModel,
} = await import("@hype/db");
await import("../../services");
const { equipItem, getLoadout, setActivePreset, unequipSlot } = await import(
	"../inventory"
);
const {
	clearEquippedTitleCache,
	equippedTitleOf,
	equippedTitles,
	forgetEquippedTitle,
	loadEquippedTitleCache,
	toEquippedTitle,
	wornTitleOf,
} = await import("./equipped");
const { gameTitleOf } = await import("./game-tag");
const { ensureGrant, ensureTitleDefinition } = await import("./grants");
const { makePlayer } = await import("./testing");

const ADMIN = { color: "#e7b53b", key: "role.admin", text: "Admin" };
const HERO = { color: "#4fe3d0", key: "hero", text: "Hero" };
const MOD = { color: "#3b9be7", key: "role.mod", text: "Mod" };
const TITLE_SLOT = 77;
const HEX = /^[0-9A-F]{6}$/;

beforeAll(async () => {
	await resetTestDatabase();
}, 120_000);

beforeEach(async () => {
	await clearTestDatabase();
	clearEquippedTitleCache();
});

afterAll(async () => {
	await clearTestDatabase();
});

/** A player holding the title `def` (not worn). */
async function holderOf(def: typeof ADMIN) {
	await ensureTitleDefinition(def);
	const player = await makePlayer();
	await ensureGrant({
		key: def.key,
		silent: true,
		source: "test",
		userId: player.id,
	});
	const copy = await InventoryItemModel.findOne({
		userId: player.userId,
	}).lean();
	if (!copy) {
		throw new Error("the grant made no copy");
	}
	const owner = { steamId: player.steamId, userId: player.userId };
	return { copy, owner, player };
}

const admin = () => holderOf(ADMIN);

/** Slots as they were before they kept which copy was picked (#1621). */
const forgetPicked = () =>
	LoadoutSlotModel.updateMany({}, { $unset: { inventoryId: 1 } });

describe("equippedTitleOf", () => {
	test("a held title is not worn until it is put in the Title slot", async () => {
		const { copy, owner, player } = await admin();
		expect(await equippedTitleOf(player.id)).toBeNull();

		await equipItem(owner, String(copy._id), 0, TITLE_SLOT);
		expect(await equippedTitleOf(player.id)).toEqual({
			color: "E7B53B",
			gameColor: expect.stringMatching(HEX),
			inventoryId: String(copy._id),
			itemId: String(copy.itemId),
			key: ADMIN.key,
			name: "Admin",
		});

		// None: the slot is emptied.
		await unequipSlot(owner, 0, TITLE_SLOT);
		expect(await equippedTitleOf(player.id)).toBeNull();
	});

	test("a preset tied to a server has its own title, in game only (#169)", async () => {
		const { copy, owner, player } = await admin();
		await equipItem(owner, String(copy._id), 2, TITLE_SLOT);
		expect(await equippedTitleOf(player.id)).toBeNull();
		expect((await equippedTitleOf(player.id, 2))?.name).toBe("Admin");
		const now = new Date();
		expect((await gameTitleOf(player.id, now)).name).toBe("");
		expect((await gameTitleOf(player.id, now, 2)).name).toBe("Admin");
		// The other way round: nothing in the tied preset is no title there.
		await setActivePreset(owner, 2);
		expect((await gameTitleOf(player.id, now)).name).toBe("Admin");
		expect((await gameTitleOf(player.id, now, 1)).name).toBe("");
	});

	test("of two copies the Unusual one is worn, with its effect (#1449)", async () => {
		const { copy, owner, player } = await admin();
		await equipItem(owner, String(copy._id), 0, TITLE_SLOT);
		await forgetPicked();
		const unusual = await InventoryItemModel.create({
			itemId: copy.itemId,
			steamId: owner.steamId,
			unusual: 13,
			userId: owner.userId,
		});
		expect(await equippedTitleOf(player.id)).toMatchObject({
			inventoryId: String(unusual._id),
			unusual: { id: 13, name: "Burning Flames" },
		});
	});

	test("the copy that was picked stays the worn one until it is gone (#1621)", async () => {
		const { copy, owner, player } = await admin();
		const unusual = await InventoryItemModel.create({
			itemId: copy.itemId,
			steamId: owner.steamId,
			unusual: 13,
			userId: owner.userId,
		});
		await equipItem(owner, String(copy._id), 0, TITLE_SLOT);
		const worn = await equippedTitleOf(player.id);
		expect(worn?.inventoryId).toBe(String(copy._id));
		expect(worn).not.toHaveProperty("unusual");

		await InventoryItemModel.deleteOne({ _id: copy._id });
		expect(await equippedTitleOf(player.id)).toMatchObject({
			inventoryId: String(unusual._id),
			unusual: { id: 13 },
		});
	});

	test("of two copies the one resized last is worn, at its size (#1676)", async () => {
		const { copy, owner, player } = await admin();
		await equipItem(owner, String(copy._id), 0, TITLE_SLOT);
		expect(await equippedTitleOf(player.id)).not.toHaveProperty("size");
		await forgetPicked();
		const resized = await InventoryItemModel.create({
			itemId: copy.itemId,
			steamId: owner.steamId,
			titleSize: { at: new Date(), percent: 130 },
			userId: owner.userId,
		});
		expect(await equippedTitleOf(player.id)).toMatchObject({
			inventoryId: String(resized._id),
			size: 130,
		});
	});

	test("only the active preset counts", async () => {
		const { copy, owner, player } = await admin();
		await equipItem(owner, String(copy._id), 1, TITLE_SLOT);
		expect(await equippedTitleOf(player.id)).toBeNull();
		await setActivePreset(owner, 1);
		expect((await equippedTitleOf(player.id))?.name).toBe("Admin");
	});

	test("a copy the player no longer owns, or an item that is not a title, shows nothing", async () => {
		const { copy, owner, player } = await admin();
		await equipItem(owner, String(copy._id), 0, TITLE_SLOT);
		await InventoryItemModel.deleteOne({ _id: copy._id });
		expect(await equippedTitleOf(player.id)).toBeNull();

		const other = await makePlayer();
		const hat = await StoreItemModel.create({
			legacyId: 9001,
			name: "Not a title",
			price: 0,
			type: "Hud Title",
		});
		await InventoryItemModel.create({
			itemId: hat._id,
			steamId: other.steamId,
			userId: other.userId,
		});
		// Written past the slot check, as old data could be.
		await LoadoutSlotModel.create({
			itemId: hat._id,
			preset: 0,
			slot: TITLE_SLOT,
			steamId: other.steamId,
			userId: other.userId,
		});
		expect(await equippedTitleOf(other.id)).toBeNull();
	});

	test("many players at once, each with their own title or none", async () => {
		const a = await admin();
		await ensureTitleDefinition(MOD);
		const b = await makePlayer();
		await ensureGrant({
			key: MOD.key,
			silent: true,
			source: "test",
			userId: b.id,
		});
		const bCopy = await InventoryItemModel.findOne({ userId: b.userId }).lean();
		const nobody = await makePlayer();
		await equipItem(a.owner, String(a.copy._id), 0, TITLE_SLOT);
		await equipItem(
			{ steamId: b.steamId, userId: b.userId },
			String(bCopy?._id),
			0,
			TITLE_SLOT
		);
		const worn = await equippedTitles([a.player.id, b.id, nobody.id]);
		expect(worn.get(a.player.id)?.name).toBe("Admin");
		expect(worn.get(b.id)?.name).toBe("Mod");
		expect(worn.has(nobody.id)).toBe(false);
	});
});

describe("worn title in memory", () => {
	test("is loaded once, kept for 30 seconds, and reloaded after a forget", async () => {
		const { copy, owner, player } = await admin();
		const now = new Date();
		await loadEquippedTitleCache(now);
		expect(wornTitleOf(player.id)).toBeNull();

		// A write that is not forgotten is not seen within the 30 seconds.
		await LoadoutSlotModel.create({
			itemId: copy.itemId,
			preset: 0,
			slot: TITLE_SLOT,
			steamId: player.steamId,
			userId: player.userId,
		});
		await loadEquippedTitleCache(now);
		expect(wornTitleOf(player.id)).toBeNull();

		forgetEquippedTitle(player.id);
		await loadEquippedTitleCache(now);
		expect(wornTitleOf(player.id)?.name).toBe("Admin");

		// The loadout services forget on their own.
		await unequipSlot(owner, 0, TITLE_SLOT);
		expect(wornTitleOf(player.id)).toBeNull();
		await loadEquippedTitleCache(now);
		expect(wornTitleOf(player.id)).toBeNull();

		await equipItem(owner, String(copy._id), 0, TITLE_SLOT);
		await loadEquippedTitleCache(now);
		expect(wornTitleOf(player.id)?.name).toBe("Admin");

		await ProfileModel.updateOne(
			{ userId: player.userId },
			{ $set: { "gameSettings.loadoutPreset": 2 } }
		);
		await loadEquippedTitleCache(new Date(now.getTime() + 31_000));
		expect(wornTitleOf(player.id)).toBeNull();
	});
});

describe("the styles of the worn copy (#1678)", () => {
	const GRADIENT = "sweep 7 4FE3D0 B48CFF";

	const pick = (id: TestPlayer["userId"], ...styles: string[]) =>
		InventoryItemModel.updateOne({ _id: id }, { $set: { styles } });

	const setLevel = (userId: TestPlayer["userId"], level: number) =>
		RoleLevelModel.updateOne(
			{ role: "hero", userId },
			{ $set: { level, reason: "Test", setAt: new Date(), setBy: userId } },
			{ upsert: true }
		);

	test("the level shows only when picked, and is the one held now", async () => {
		const { copy, owner, player } = await holderOf(HERO);
		await setLevel(player.userId, 2);
		await equipItem(owner, String(copy._id), 0, TITLE_SLOT);
		expect(await equippedTitleOf(player.id)).not.toHaveProperty("level");
		expect((await gameTitleOf(player.id)).name).toBe("Hero");

		await pick(copy._id, "level");
		expect(await equippedTitleOf(player.id)).toMatchObject({
			level: 2,
			name: "Hero",
		});
		await setLevel(player.userId, 3);
		expect((await equippedTitleOf(player.id))?.level).toBe(3);
		expect((await gameTitleOf(player.id)).name).toBe("Hero Lv 3");

		// Without a level the title is only its words.
		await RoleLevelModel.deleteMany({ userId: player.userId });
		expect(await equippedTitleOf(player.id)).not.toHaveProperty("level");
		expect((await gameTitleOf(player.id)).name).toBe("Hero");
	});

	test("still colours and no effect, on the site and in the game", async () => {
		const { copy, owner, player } = await admin();
		await equipItem(owner, String(copy._id), 0, TITLE_SLOT);
		// Nothing to stop: a solid title is not told apart.
		await pick(copy._id, "quiet", "still");
		expect(await equippedTitleOf(player.id)).not.toHaveProperty("still");

		await StoreItemModel.updateOne(
			{ _id: copy.itemId },
			{ $set: { function: GRADIENT } }
		);
		await InventoryItemModel.updateOne(
			{ _id: copy._id },
			{ $set: { unusual: 13 } }
		);
		for (const title of await Promise.all([
			equippedTitleOf(player.id),
			gameTitleOf(player.id),
		])) {
			expect(title).toMatchObject({ name: "Admin", still: true });
			expect(title).not.toHaveProperty("gradient");
			expect(title).not.toHaveProperty("unusual");
		}

		await pick(copy._id);
		for (const title of await Promise.all([
			equippedTitleOf(player.id),
			gameTitleOf(player.id),
		])) {
			expect(title).toHaveProperty("gradient");
			expect(title).toHaveProperty("unusual");
			expect(title).not.toHaveProperty("still");
		}
	});

	test("the Unusual copy is worn, then a styled one, never a wrapped one", async () => {
		const { copy, owner, player } = await admin();
		await equipItem(owner, String(copy._id), 0, TITLE_SLOT);
		await forgetPicked();
		const more = (fields: Record<string, unknown>) =>
			InventoryItemModel.create({
				itemId: copy.itemId,
				steamId: owner.steamId,
				userId: owner.userId,
				...fields,
			});
		const wornId = async () => {
			const worn = (await equippedTitleOf(player.id))?.inventoryId;
			// The loadout names the same copy.
			const { presets } = await getLoadout(player.userId);
			const slot = presets[0]?.slots.find((one) => one.slot === TITLE_SLOT);
			expect(slot?.copyId).toBe(worn);
			return worn;
		};
		const wrap = { at: new Date(), by: owner.userId };
		await more({ styles: ["still"], wrap });
		expect(await wornId()).toBe(String(copy._id));
		const styled = await more({ styles: ["still"] });
		expect(await wornId()).toBe(String(styled._id));
		const unusual = await more({ unusual: 13 });
		expect(await wornId()).toBe(String(unusual._id));
	});
});

describe("title gradients (#1343)", () => {
	const id = "64b000000000000000000001";
	test("the Titan+ title and a title of the day carry their preset", () => {
		expect(
			toEquippedTitle(
				{ _id: id as never, name: "Titan+", titleKey: "plus" },
				"c"
			).gradient
		).toStartWith("sweep 7 9EFFEF");
		expect(
			toEquippedTitle(
				{
					_id: id as never,
					name: "Secret Saxton",
					titleKey: "leaderboard.daily.gift-giver",
				},
				"c"
			).gradient
		).toBe("sweep 6 FF6F6F FFF1DC 7FE08A FFD27A");
	});

	test("a title's own spec in `function` counts; a solid colour has none", () => {
		const own = toEquippedTitle(
			{
				_id: id as never,
				function: "pulse 5 ff0000 0000ff",
				name: "Title: Duo",
			},
			"c"
		);
		expect(own.gradient).toBe("pulse 5 FF0000 0000FF");
		expect(own.name).toBe("Duo");
		const solid = toEquippedTitle(
			{ _id: id as never, function: "#E7B53B", name: "Title: Gold" },
			"c"
		);
		expect(solid.gradient).toBeUndefined();
		expect(solid.color).toBe("E7B53B");
	});
});

describe("title sizes (#1676)", () => {
	const item = { _id: "64b000000000000000000001" as never, name: "Admin" };
	const sizeOf = (percent: number | null) =>
		toEquippedTitle(item, "c", null, null, percent).size;

	test("a size past a limit is shown at the limit, and the normal size is absent", () => {
		expect(sizeOf(125)).toBe(125);
		expect(sizeOf(900)).toBe(150);
		expect(sizeOf(1)).toBe(75);
		expect(sizeOf(100)).toBeUndefined();
		expect(sizeOf(null)).toBeUndefined();
	});
});

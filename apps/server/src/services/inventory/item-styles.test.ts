// Item styles (#1678): which styles a copy offers, turning one on and off,
// every refusal, that a style goes with the copy in a trade while the level is
// always the one its owner has now, and that nobody else is told a level the
// copy hides.
import { describe, expect, test } from "bun:test";
import { ITEM_STYLES, type ItemStyle } from "@hype/contracts/item-styles";
import { NAME_TAG_SLOT } from "@hype/contracts/name-tags";
import { TITLE_SLOT_ID } from "@hype/contracts/player-titles";
import {
	BANK_COPY_FIELDS,
	InventoryItemModel,
	ITEM_COPY_FIELDS,
	ProfileModel,
	RoleLevelModel,
	StoreItemModel,
} from "@hype/db";
import {
	GAME_ITEM_STYLES,
	InventoryItemDetailSchema,
} from "@hype/game-contract";
import { loadLoadoutSection } from "../game/items/loadout-section";
import { inventoryDetail } from "../game/items/reads";
import { acceptOffer } from "../market/trades";
import {
	actor,
	giveCopy,
	makePlayer,
	makeStoreItem,
	type Player,
	rowIdOf,
	sendTrade,
	setupHistoryDb,
} from "./history-test-helpers";
import { setItemStyle } from "./item-styles";
import { equipItem } from "./loadout";
import { getLoadout } from "./loadout-read";
import { loadNameTags } from "./name-tags";
import { inspectItem, listInventory } from "./queries";

setupHistoryDb();

const GRADIENT = "sweep 7 4FE3D0 B48CFF";

/** The error code of a refused call. */
const codeOf = (call: Promise<unknown>): Promise<string> =>
	call.then(
		() => "done",
		(error: { code?: string }) => error.code ?? String(error)
	);

const pick = (player: Player, itemId: string, style: ItemStyle, on = true) =>
	setItemStyle({
		itemId,
		on,
		steamId: player.steamId,
		style,
		userId: player.userId,
	});

/** Staff set the player's level of a role by hand (#1431). */
const setLevel = (
	player: Player,
	role: "contributor" | "hero",
	level: number
) =>
	RoleLevelModel.updateOne(
		{ role, userId: player.userId },
		{
			$set: { level, reason: "Test", setAt: new Date(), setBy: player.userId },
		},
		{ upsert: true }
	);

/** A copy of the Hero role title of `player`, whose Hero level is `level`. */
async function heroTitle(player: Player, level: number) {
	const item = await makeStoreItem({
		function: "4FE3D0",
		name: "Title: Hero",
		type: "Player Title",
	});
	await StoreItemModel.updateOne(
		{ _id: item._id },
		{ $set: { titleKey: "hero" } }
	);
	await setLevel(player, "hero", level);
	return await giveCopy(player, item._id);
}

/** A tradable copy of a title whose own colours move. */
async function movingTitle(player: Player) {
	const item = await makeStoreItem({
		function: GRADIENT,
		name: "Title: Aurora",
		type: "Player Title",
	});
	await StoreItemModel.updateOne(
		{ _id: item._id },
		{ $set: { isTradable: true } }
	);
	return await giveCopy(player, item._id);
}

const stored = async (id: string) => [
	...((await InventoryItemModel.findById(id).lean())?.styles ?? []),
];

const seen = async (id: string, by: Player) =>
	(await inspectItem(id, { id: String(by.userId) }))?.item;

const gameSlots = async (player: Player) =>
	(
		await loadLoadoutSection({
			profile: await ProfileModel.findOne({ userId: player.userId }).lean(),
			steamId: player.steamId,
			userId: player.userId,
		} as unknown as Parameters<typeof loadLoadoutSection>[0])
	).slots;

test("the game knows the same styles, and every move carries them", () => {
	expect([...GAME_ITEM_STYLES]).toEqual([...ITEM_STYLES]);
	expect(ITEM_COPY_FIELDS).toContain("styles");
	expect(BANK_COPY_FIELDS).toContain("styles");
});

describe("what a copy offers", () => {
	test("only what it has: a level, moving colours, an effect", async () => {
		const ann = await makePlayer("Ann");
		const hero = await heroTitle(ann, 2);
		const aurora = await movingTitle(ann);
		const plain = await makeStoreItem({ name: "Party Hat", type: "Trail" });
		const hat = await giveCopy(ann, plain._id);

		// Everything is off until its owner picks it.
		expect((await seen(hero.id, ann))?.styles).toEqual({
			level: 2,
			offered: ["level"],
			picked: [],
		});
		expect((await seen(aurora.id, ann))?.styles).toEqual({
			level: null,
			offered: ["still"],
			picked: [],
		});
		expect((await seen(hat.id, ann))?.styles).toBeNull();

		await InventoryItemModel.updateOne(
			{ _id: aurora.id },
			{ $set: { unusual: 13 } }
		);
		expect((await seen(aurora.id, ann))?.styles?.offered).toEqual([
			"still",
			"quiet",
		]);
		expect(await codeOf(pick(ann, hat.id, "level"))).toBe("NOT_OFFERED");
		expect(await codeOf(pick(ann, hero.id, "still"))).toBe("NOT_OFFERED");
		expect(await codeOf(pick(ann, hero.id, "quiet"))).toBe("NOT_OFFERED");
		expect(await stored(hero.id)).toEqual([]);
	});

	test("a role title carries its key for the preview, other items none", async () => {
		const ann = await makePlayer("Ann");
		const hero = await heroTitle(ann, 1);
		const aurora = await movingTitle(ann);
		expect((await seen(hero.id, ann))?.titleKey).toBe("hero");
		expect(await seen(aurora.id, ann)).not.toHaveProperty("titleKey");
		const { items } = await listInventory(
			ann.userId,
			{ limit: 20, mode: "inspect", order: 3, page: 1 },
			{ id: String(ann.userId) }
		);
		expect(items.find((item) => item.id === hero.id)).toMatchObject({
			styles: { level: 1, offered: ["level"], picked: [] },
			titleKey: "hero",
		});
	});
});

describe("picking a style", () => {
	test("goes on once, answers with the name it now shows, and comes off", async () => {
		const ann = await makePlayer("Ann");
		const { id } = await heroTitle(ann, 2);

		expect(await pick(ann, id, "level")).toMatchObject({
			itemId: id,
			message: "Hero Lv 2 now shows its level.",
			name: "Hero Lv 2",
			title: true,
		});
		await pick(ann, id, "level");
		expect(await stored(id)).toEqual(["level"]);

		expect(await pick(ann, id, "level", false)).toMatchObject({
			message: "Hero no longer shows its level.",
			name: "Hero",
			styles: { offered: ["level"], picked: [] },
		});
		expect(await stored(id)).toEqual([]);
		// Off again is no error.
		await pick(ann, id, "level", false);
	});

	test("the shown level is the one the owner has now", async () => {
		const ann = await makePlayer("Ann");
		const { id } = await heroTitle(ann, 1);
		await pick(ann, id, "level");
		await setLevel(ann, "hero", 3);
		expect((await seen(id, ann))?.styles?.level).toBe(3);

		// The level ends: nothing is shown, and the style can still come off.
		await RoleLevelModel.deleteMany({ userId: ann.userId });
		expect((await seen(id, ann))?.styles).toBeNull();
		await pick(ann, id, "level", false);
		expect(await stored(id)).toEqual([]);
	});

	test("a medal shows the level its owner has in the role", async () => {
		const ann = await makePlayer("Ann");
		const medal = await makeStoreItem({
			function: "medal:contributor-1",
			name: "Contributor Medal",
			type: "Medal",
		});
		const { id } = await giveCopy(ann, medal._id);
		await setLevel(ann, "contributor", 3);
		expect(await pick(ann, id, "level")).toMatchObject({
			name: "Contributor Medal Lv 3",
			title: false,
		});
	});

	test("another player's copy and a wrapped one are refused", async () => {
		const ann = await makePlayer("Ann");
		const bob = await makePlayer("Bob");
		const { id } = await heroTitle(ann, 2);
		expect(await codeOf(pick(bob, id, "level"))).toBe("ITEM_NOT_FOUND");

		await InventoryItemModel.updateOne(
			{ _id: id },
			{ $set: { wrap: { at: new Date(), by: ann.userId } } }
		);
		expect(await codeOf(pick(ann, id, "level"))).toBe("ITEM_WRAPPED");
		expect(await stored(id)).toEqual([]);
	});

	test("goes with the copy in a trade", async () => {
		const ann = await makePlayer("Ann");
		const bob = await makePlayer("Bob");
		const { id, serial } = await movingTitle(ann);
		await pick(ann, id, "still");
		await acceptOffer(actor(bob), await sendTrade(ann, bob, [id]));
		const got = await rowIdOf(serial);
		expect(await stored(got)).toEqual(["still"]);
		expect((await seen(got, bob))?.styles?.picked).toEqual(["still"]);
	});
});

describe("what others see", () => {
	test("never a hidden level, and never what the owner could pick", async () => {
		const ann = await makePlayer("Ann");
		const bob = await makePlayer("Bob");
		const { id } = await heroTitle(ann, 2);
		expect((await seen(id, bob))?.styles).toBeNull();
		expect((await inspectItem(id))?.item.styles).toBeNull();

		await pick(ann, id, "level");
		expect((await seen(id, bob))?.styles).toEqual({
			level: 2,
			offered: [],
			picked: ["level"],
		});
	});
});

describe("in game and in the loadout", () => {
	test("the item detail lists the styles with their words", async () => {
		const ann = await makePlayer("Ann");
		const { id } = await heroTitle(ann, 2);
		await pick(ann, id, "level");
		const detail = InventoryItemDetailSchema.parse(
			await inventoryDetail(ann.userId, 0, id)
		);
		expect(detail.name).not.toContain("Lv");
		expect(detail.styles).toEqual([
			{ choices: ["Level hidden", "Show level"], id: "level", on: true },
		]);
	});

	test("a worn name tag stands still in its one colour", async () => {
		const ann = await makePlayer("Ann");
		const tag = await makeStoreItem({
			function: "e7b53b",
			name: "Name Tag: Sir",
			type: "Name Tag",
		});
		const { id } = await giveCopy(ann, tag._id);
		await InventoryItemModel.updateOne(
			{ _id: id },
			{ $set: { paint: { at: new Date(), key: "custom", spec: GRADIENT } } }
		);
		await equipItem(ann, id, 0, NAME_TAG_SLOT.front);
		const front = async () =>
			(await loadNameTags([{ userId: String(ann.userId) }])).get(
				String(ann.userId)
			)?.front;
		const painted = await front();
		expect(painted?.gradient).toBe(GRADIENT);
		const [moving] = Object.values(await gameSlots(ann));
		expect(moving?.gradient).toBe(GRADIENT);

		await pick(ann, id, "still");
		const plain = await front();
		expect(plain).not.toHaveProperty("gradient");
		expect(plain?.color).toBe(painted?.color ?? "");
		const [still] = Object.values(await gameSlots(ann));
		expect(still).not.toHaveProperty("gradient");
		expect(still?.function).toBe(moving?.function ?? "");
	});

	test("a worn title drops its gradient and effect, and the loadout names its copy", async () => {
		const ann = await makePlayer("Ann");
		const { id } = await movingTitle(ann);
		await InventoryItemModel.updateOne({ _id: id }, { $set: { unusual: 13 } });
		await equipItem(ann, id, 0, TITLE_SLOT_ID);
		const worn = async () => Object.values(await gameSlots(ann))[0];
		expect(await worn()).toMatchObject({
			function: GRADIENT,
			unusual: "hat superrare_burning1",
		});

		await pick(ann, id, "still");
		await pick(ann, id, "quiet");
		expect(await worn()).not.toHaveProperty("unusual");
		expect((await worn())?.function).not.toContain("sweep");

		const { presets } = await getLoadout(ann.userId);
		const slots = presets[0]?.slots ?? [];
		expect(slots.find((s) => s.slot === TITLE_SLOT_ID)).toMatchObject({
			copyId: id,
			item: { unusual: { id: 13 } },
		});
		expect(slots.filter((s) => s.copyId)).toHaveLength(1);
	});
});

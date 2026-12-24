// The preview of an Auto slot (#1772) on a real database: which copy of each
// missing item it takes, and which copies it leaves alone and why.
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	setDefaultTimeout,
	test,
} from "bun:test";
import {
	AUTO_SLOT_NEVER,
	type AutoSlotChoices,
	type AutoSlotLeft,
	type AutoSlotNever,
} from "@hype/contracts/collection-auto-slot";
import {
	InventoryItemModel,
	ItemTextModel,
	LoadoutSlotModel,
	mongoose,
	TradeItemModel,
	TradeOfferModel,
	TradePostModel,
} from "@hype/db";

import { player } from "../../testing/contracts-hub-fixtures";
import {
	clearTestDatabase,
	resetTestDatabase,
	SERVER_TEST_DB_URL,
} from "../../testing/db";

process.env.DATABASE_URL = SERVER_TEST_DB_URL;
process.env.JOBS_ENABLED = "false";
await import("../game");
const { makeItem } = await import("../../testing/bulk-job-fixtures");
const { autoSlotPreview } = await import("./auto-slot");
const { slotIntoCollection } = await import("./collection");
const { grantItems } = await import("./testing");

setDefaultTimeout(60_000);

beforeAll(async () => {
	if (mongoose.connection.readyState !== 1) {
		await mongoose.connect(SERVER_TEST_DB_URL);
	}
	await resetTestDatabase();
});

beforeEach(async () => {
	await clearTestDatabase();
});

afterAll(async () => {
	await clearTestDatabase();
	await mongoose.disconnect();
});

type Owner = Awaited<ReturnType<typeof player>>;

const DEFAULTS: AutoSlotChoices = {
	moreThan: 1,
	never: [...AUTO_SLOT_NEVER],
	order: "lowest",
	qualities: null,
	sections: null,
};

const preview = (owner: Owner, choices: Partial<AutoSlotChoices> = {}) =>
	autoSlotPreview(owner, { ...DEFAULTS, ...choices });

/** The picked copies and the reasons, without the views. */
async function picks(owner: Owner, choices: Partial<AutoSlotChoices> = {}) {
	const { copies, left } = await preview(owner, choices);
	return { ids: copies.map(({ id }) => id), left };
}

const emote = (fields: Record<string, unknown> = {}) =>
	makeItem({ price: 100, quality: "Rare", type: "Emote", ...fields });

const mark = (id: unknown, fields: Record<string, unknown>) =>
	InventoryItemModel.updateOne({ _id: id }, { $set: fields });

/** One emote and the player's `n` copies of it, the oldest first. */
async function seed(owner: Owner, n: number) {
	const { _id } = await emote();
	const ids = (await grantItems(owner, _id, n)).map(String).toSorted();
	return { ids, itemId: String(_id) };
}

describe("quantity", () => {
	test("the last copy stays unless zero is chosen", async () => {
		const owner = await player();
		const { ids } = await seed(owner, 1);
		expect(await picks(owner)).toEqual({
			ids: [],
			left: [{ count: 1, reason: "few" }],
		});
		expect(await picks(owner, { moreThan: 0 })).toEqual({ ids, left: [] });
	});

	test("only items with more copies than the limit", async () => {
		const owner = await player();
		await seed(owner, 3);
		expect((await picks(owner, { moreThan: 2 })).ids).toHaveLength(1);
		expect(await picks(owner, { moreThan: 3 })).toEqual({
			ids: [],
			left: [{ count: 1, reason: "few" }],
		});
	});
});

/** Puts this copy in the next preset of its owner's loadout. */
async function wear(id: string) {
	const copy = await InventoryItemModel.findById(id).lean();
	const userId = copy?.userId;
	const preset = await LoadoutSlotModel.countDocuments({ userId });
	const { itemId } = copy ?? {};
	await LoadoutSlotModel.create({
		inventoryId: id,
		itemId,
		preset,
		slot: 12,
		userId,
	});
}

/** Makes a copy one a rule is about. */
const MARKS: Record<AutoSlotNever, (id: string) => PromiseLike<unknown>> = {
	changed: (id) => mark(id, { titleSize: { at: new Date(), percent: 125 } }),
	equipped: wear,
	favourite: (id) => mark(id, { favourite: true }),
	painted: (id) =>
		mark(id, {
			paint: { at: new Date(), key: "pink-as-hell", spec: "#ff69b4" },
		}),
	shiny: (id) => mark(id, { shiny: true }),
	unusual: (id) => mark(id, { unusual: 13 }),
};

describe("never use", () => {
	for (const rule of AUTO_SLOT_NEVER) {
		test(`${rule}: another copy is taken, or none`, async () => {
			const owner = await player();
			const { ids } = await seed(owner, 2);
			const [first = "", second = ""] = ids;
			await MARKS[rule](first);
			expect(await picks(owner, { order: "oldest" })).toEqual({
				ids: [second],
				left: [],
			});
			await MARKS[rule](second);
			expect(await picks(owner, { order: "oldest" })).toEqual({
				ids: [],
				left: [{ count: 1, reason: rule }],
			});
			// Switched off by the player.
			const others = AUTO_SLOT_NEVER.filter((one) => one !== rule);
			expect(await picks(owner, { never: others, order: "oldest" })).toEqual({
				ids: [first],
				left: [],
			});
		});
	}

	test("with the Shiny rule off, a plain copy still goes first (#313)", async () => {
		const owner = await player();
		const { ids } = await seed(owner, 2);
		await mark(ids[0], { shiny: true });
		const never = AUTO_SLOT_NEVER.filter((one) => one !== "shiny");
		expect((await picks(owner, { never, order: "oldest" })).ids).toEqual([
			ids[1] ?? "",
		]);
	});

	test("equipped once and taken off: free again (#1899)", async () => {
		const owner = await player();
		const { ids } = await seed(owner, 2);
		await mark(ids[0], { loadoutSlot: 12 });
		expect(await picks(owner, { order: "oldest" })).toEqual({
			ids: [ids[0] ?? ""],
			left: [],
		});
	});

	test("equipped by item: the copy that is shown", async () => {
		const owner = await player();
		const { ids, itemId } = await seed(owner, 2);
		await LoadoutSlotModel.create({ itemId, slot: 12, userId: owner.userId });
		expect(await picks(owner, { order: "oldest" })).toEqual({
			ids: [ids[1] ?? ""],
			left: [],
		});
	});

	test("equipped by copy: the picked one, not the first", async () => {
		const owner = await player();
		const { ids, itemId } = await seed(owner, 2);
		await LoadoutSlotModel.create({
			inventoryId: ids[1],
			itemId,
			slot: 12,
			userId: owner.userId,
		});
		expect(await picks(owner, { order: "newest" })).toEqual({
			ids: [ids[0] ?? ""],
			left: [],
		});
	});

	test("equipped, but the picked copy is gone: the one shown in its place", async () => {
		const owner = await player();
		const { ids, itemId } = await seed(owner, 2);
		await LoadoutSlotModel.create({
			inventoryId: new mongoose.Types.ObjectId(),
			itemId,
			slot: 12,
			userId: owner.userId,
		});
		expect(await picks(owner, { order: "oldest" })).toEqual({
			ids: [ids[1] ?? ""],
			left: [],
		});
	});

	test("changed: the copy with the player's own text", async () => {
		const owner = await player();
		const { ids, itemId } = await seed(owner, 2);
		await ItemTextModel.create({
			itemId,
			text: "mine",
			userId: owner.userId,
		});
		expect(await picks(owner, { order: "oldest" })).toEqual({
			ids: [ids[1] ?? ""],
			left: [],
		});
	});

	/** With every switch off, the marked copy still stays. */
	async function expectLocked(owner: Owner, reason: AutoSlotLeft) {
		expect(await picks(owner, { moreThan: 0, never: [] })).toEqual({
			ids: [],
			left: [{ count: 1, reason }],
		});
	}

	test("a copy in a pending trade offer, always", async () => {
		const [owner, partner] = [await player(), await player()];
		const { ids, itemId } = await seed(owner, 1);
		const offer = await TradeOfferModel.create({
			partnerId: owner.userId,
			partnerSteamId: owner.steamId,
			senderId: partner.userId,
			senderSteamId: partner.steamId,
			status: "pending",
		});
		await TradeItemModel.create({
			inventoryItemId: ids[0],
			itemId,
			ownerId: owner.userId,
			tradeId: offer._id,
		});
		await expectLocked(owner, "trade");
		await TradeOfferModel.updateOne(
			{ _id: offer._id },
			{ $set: { status: "declined" } }
		);
		expect(await picks(owner, { moreThan: 0 })).toEqual({ ids, left: [] });
	});

	test("a copy in an open trade post, always", async () => {
		const owner = await player();
		const { ids, itemId } = await seed(owner, 1);
		await TradePostModel.create({
			code: "autoslot",
			expiresAt: new Date(Date.now() + 86_400_000),
			has: [{ inventoryItemId: ids[0], itemId }],
			slot: 0,
			status: "open",
			steamId: owner.steamId,
			userId: owner.userId,
		});
		await expectLocked(owner, "trade");
	});

	test("a present the player wrapped, always", async () => {
		const owner = await player();
		const { ids } = await seed(owner, 1);
		await mark(ids[0], { wrap: { at: new Date(), by: owner.userId } });
		await expectLocked(owner, "wrapped");
	});

	test("a present of somebody else is not told", async () => {
		const [owner, giver] = [await player(), await player()];
		const { ids } = await seed(owner, 1);
		await mark(ids[0], { wrap: { at: new Date(), by: giver.userId } });
		expect(await picks(owner, { moreThan: 0, never: [] })).toEqual({
			ids: [],
			left: [],
		});
	});
});

describe("which copy", () => {
	test("by level or by age", async () => {
		const owner = await player();
		const { ids } = await seed(owner, 3);
		const [old = "", middle = "", young = ""] = ids;
		await mark(old, { level: 40 });
		await mark(middle, { level: 7 });
		await mark(young, { level: 90 });
		expect((await picks(owner)).ids).toEqual([middle]);
		expect((await picks(owner, { order: "highest" })).ids).toEqual([young]);
		expect((await picks(owner, { order: "oldest" })).ids).toEqual([old]);
		expect((await picks(owner, { order: "newest" })).ids).toEqual([young]);
		const { copies } = await preview(owner);
		// Its own level (#1621), and all the copies it was chosen from.
		expect(copies[0]).toMatchObject({ item: { level: 7 }, owned: 3 });
	});
});

describe("what is offered", () => {
	test("the chosen sections and rarities, nothing in the book", async () => {
		const owner = await player();
		const rare = await seed(owner, 2);
		const epic = await emote({ quality: "Epic" });
		await grantItems(owner, epic._id, 2);
		const all = await preview(owner);
		expect(all.copies).toHaveLength(2);
		expect(all.sections).toMatchObject([{ key: "type-emote", missing: 2 }]);
		expect(all.copies[0]?.sections).toEqual(["type-emote"]);
		expect((await picks(owner, { sections: ["supply"] })).ids).toEqual([]);
		expect(
			(await preview(owner, { qualities: ["Epic"] })).copies.map(
				({ item }) => item.itemId
			)
		).toEqual([String(epic._id)]);
		// Slotted by hand: no longer missing.
		await slotIntoCollection(owner, rare.ids[0] ?? "");
		const after = await preview(owner, { moreThan: 0 });
		expect(after.copies.map(({ item }) => item.itemId)).toEqual([
			String(epic._id),
		]);
	});

	test("the XP it promises is the XP a slot pays", async () => {
		const owner = await player();
		await seed(owner, 2);
		const { copies } = await preview(owner);
		const { reward } = await slotIntoCollection(owner, copies[0]?.id ?? "");
		expect(copies[0]?.xp).toBe(reward);
		expect(reward).toBeGreaterThan(0);
	});
});

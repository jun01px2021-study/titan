// The chat prefix "Title" (#814): the worn title, else the newest awarded one
// still held; no staff role, no Sponsor; gone with the title, in the list a
// player picks from and in the check of a write. The other earned prefixes of
// the same answer follow what changed too.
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
	SeasonModel,
	SeasonPlayerModel,
	StoreItemModel,
	TitleGrantModel,
} = await import("@hype/db");
await import("../../services");
const { chatPrefixTexts, heldPrefixesOf } = await import(
	"../core/chat-prefixes"
);
const { assertMayChange, playerSettingsView } = await import(
	"../core/player-settings"
);
const { equipItem, unequipSlot } = await import("../inventory");
const { clearCache } = await import("../stats/cache");
const { CHAT_TITLE_BYTES, chatTitleOf, chatTitleText } = await import(
	"./chat-title"
);
const { ensureGrant, ensureTitleDefinition, revokeGrant } = await import(
	"./grants"
);
const { makePlayer } = await import("./testing");

const TITLE_PREFIX = 32;
const TITLE_SLOT = 77;
const HEX = /^[0-9A-F]{6}$/;

beforeAll(async () => {
	await resetTestDatabase();
}, 120_000);

beforeEach(async () => {
	await clearTestDatabase();
	clearCache("seasons:");
});

afterAll(async () => {
	await clearTestDatabase();
});

/** Give the title `key` that reads `text`, awarded `daysAgo`; returns the copy's id. */
async function award(
	player: TestPlayer,
	key: string,
	text: string,
	daysAgo = 0
): Promise<string> {
	const { _id: itemId } = await ensureTitleDefinition({
		color: "#4fe3d0",
		key,
		text,
	});
	const { status } = await ensureGrant({
		key,
		silent: true,
		source: "test",
		userId: player.id,
	});
	expect(status).toBe("granted");
	await TitleGrantModel.updateOne(
		{ key, userId: player.userId },
		{ $set: { grantedAt: new Date(Date.now() - daysAgo * 86_400_000) } }
	);
	const copy = await InventoryItemModel.findOne({
		itemId,
		userId: player.userId,
	}).lean();
	return String(copy?._id);
}

const ownerOf = ({ steamId, userId }: TestPlayer) => ({ steamId, userId });
const textOf = async (player: TestPlayer) =>
	(await chatTitleOf(player.userId))?.text ?? null;

describe("which title shows", () => {
	test("none without a title, else the newest awarded one", async () => {
		const player = await makePlayer();
		expect(await chatTitleOf(player.userId)).toBeNull();
		await award(player, "event.fishing", "Angler", 3);
		await award(player, "hero", "Hero", 1);
		await award(player, "event.host", "Event Host", 2);
		expect(await chatTitleOf(player.userId)).toEqual({
			color: expect.stringMatching(HEX),
			text: "Hero",
		});
	});

	test("the worn title comes first", async () => {
		const player = await makePlayer();
		const angler = await award(player, "event.fishing", "Angler", 3);
		await award(player, "hero", "Hero");
		await equipItem(ownerOf(player), angler, 0, TITLE_SLOT);
		expect(await textOf(player)).toBe("Angler");
		await unequipSlot(ownerOf(player), 0, TITLE_SLOT);
		expect(await textOf(player)).toBe("Hero");
	});

	test("a staff role and the Sponsor title never show, worn or not", async () => {
		const player = await makePlayer();
		const mod = await award(player, "role.mod", "Mod");
		await award(player, "sponsor", "Sponsor");
		expect(await textOf(player)).toBeNull();
		await equipItem(ownerOf(player), mod, 0, TITLE_SLOT);
		expect(await textOf(player)).toBeNull();
		await award(player, "hero", "Hero", 9);
		expect(await textOf(player)).toBe("Hero");
	});

	test("a title staff renamed shows its new words", async () => {
		const player = await makePlayer();
		await award(player, "hero", "Hero");
		await StoreItemModel.updateOne(
			{ titleKey: "hero" },
			{ $set: { name: "Title: Big Hero" } }
		);
		expect(await textOf(player)).toBe("Big Hero");
	});
});

describe("who may pick it", () => {
	const pick = async (player: TestPlayer) => {
		const viewer = {
			held: await heldPrefixesOf(player),
			plus: false,
			role: null,
		};
		return {
			locked: playerSettingsView({}, viewer).lockedOptions.chatPrefix,
			save: () => assertMayChange({ chatPrefix: TITLE_PREFIX }, viewer),
		};
	};

	test("not offered and refused without a title, again once it is taken away", async () => {
		const player = await makePlayer();
		const before = await pick(player);
		expect(before.locked).toContain(TITLE_PREFIX);
		expect(before.save).toThrow("You cannot use this chat prefix");

		const copy = await award(player, "hero", "Hero");
		await equipItem(ownerOf(player), copy, 0, TITLE_SLOT);
		const holding = await pick(player);
		expect(holding.locked).not.toContain(TITLE_PREFIX);
		expect(holding.save).not.toThrow();

		expect(await revokeGrant({ key: "hero", userId: player.id })).toBe(true);
		expect((await chatPrefixTexts(player)).title).toEqual({
			color: "",
			text: "",
		});
		const after = await pick(player);
		expect(after.locked).toContain(TITLE_PREFIX);
		expect(after.save).toThrow("You cannot use this chat prefix");
	});
});

test("the season place follows a rank change", async () => {
	const now = Date.now();
	await SeasonModel.create({
		endsAt: new Date(now + 86_400_000),
		name: "Season 1",
		number: 1,
		startsAt: new Date(now - 86_400_000),
	});
	const [first, second] = [await makePlayer(), await makePlayer()];
	const row = ({ steamId, userId }: TestPlayer, xp: number) => ({
		season: 1,
		steamId,
		userId,
		xp,
	});
	await SeasonPlayerModel.create([row(first, 500), row(second, 100)]);
	const place = async () => (await chatPrefixTexts(second)).seasonRank.text;
	expect(await place()).toBe("#2 S1");
	await SeasonPlayerModel.updateOne(
		{ userId: second.userId },
		{ $set: { xp: 900 } }
	);
	// The season part is kept for a minute.
	clearCache("seasons:");
	expect(await place()).toBe("#1 S1");
});

describe("chatTitleText", () => {
	test("a short title stays, with its level", () => {
		expect(chatTitleText("Contributor", 3)).toBe("Contributor Lv 3");
		expect(chatTitleText("Hero")).toBe("Hero");
	});

	test("a long title is cut by bytes, and keeps its level", () => {
		const long = chatTitleText("The Longest Title Anyone Ever Got In Game", 12);
		expect(long).toBe("The Longest Title Anyone Ever Go.. Lv 12");
		const wide = chatTitleText("カ".repeat(40));
		expect(wide).toBe(`${"カ".repeat(12)}..`);
		for (const text of [long, wide]) {
			expect(Buffer.byteLength(text)).toBeLessThanOrEqual(CHAT_TITLE_BYTES);
		}
	});

	test("colour markup and control bytes are left out", () => {
		expect(chatTitleText("{red}Hot\u0007 Shot")).toBe("Hot Shot");
		expect(chatTitleText("{red}")).toBe("");
	});
});

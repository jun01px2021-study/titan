// The news of a new medal (#769): one notification and one feed entry when it
// is earned, never for medals a player had earned before: those of a backfill
// and of a player's first sync. A backfill may run again.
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
	DonationModel,
	InventoryItemModel,
	MedalGrantModel,
	NotificationModel,
	PostModel,
	ProfileModel,
} = await import("@hype/db");
const { medalItemDef } = await import("@hype/contracts/medal-items");
await import("../../services");
const { makePlayer } = await import("../titles/testing");
const { announcedName, medalNews } = await import("./announce");
const { syncMedalItems } = await import("./items");

type Player = Awaited<ReturnType<typeof makePlayer>>;

/** The medals each notification of a player names, the oldest first. */
async function notes(player: Player): Promise<string[][]> {
	const rows = await NotificationModel.find({
		recipientId: player.userId,
		type: "medal.earned",
	})
		.sort({ _id: 1 })
		.lean<{ payload?: { medals?: string[] } }[]>();
	return rows.map((row) => row.payload?.medals ?? []);
}

/** The medals each feed entry of a player names. */
async function posts(player: Player): Promise<string[][]> {
	const rows = await PostModel.find({
		authorId: player.userId,
		kind: "medal_earned",
	})
		.sort({ _id: 1 })
		.lean<{ payload?: { things?: { id?: string }[] } }[]>();
	return rows.map((row) =>
		(row.payload?.things ?? []).map((thing) => thing.id ?? "")
	);
}

/** A donation of this many cents: 500 is Donor I, 2,500 Donor II. */
const donate = (player: Player, amountCents: number) =>
	DonationModel.create({
		amountCents,
		currency: "USD",
		date: new Date(),
		steamId: player.steamId,
		userId: player.userId,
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

describe("medals a player had earned before", () => {
	test("the first sync hands them out without a word", async () => {
		const player = await makePlayer();
		await donate(player, 2500);
		const run = await syncMedalItems(player.userId);
		expect(run.granted).toBeGreaterThanOrEqual(3);
		expect(await notes(player)).toEqual([]);
		expect(await posts(player)).toEqual([]);
	});

	test("a backfill tells nobody, and a second run writes nothing", async () => {
		const player = await makePlayer();
		// Not the first sync: the player holds medals already.
		await syncMedalItems(player.userId);
		await donate(player, 2500);

		const dry = await syncMedalItems(player.userId, {
			dryRun: true,
			source: "backfill",
		});
		expect(dry.granted).toBe(0);
		expect(dry.earned - dry.held).toBe(2);

		const first = await syncMedalItems(player.userId, { source: "backfill" });
		expect(first.granted).toBe(2);
		const count = () =>
			Promise.all([
				MedalGrantModel.countDocuments({ userId: player.userId }),
				InventoryItemModel.countDocuments({ userId: player.userId }),
			]);
		const before = await count();
		expect(before).toEqual([first.earned, first.earned]);

		const again = await syncMedalItems(player.userId, { source: "backfill" });
		expect(again).toMatchObject({ created: 0, granted: 0 });
		expect(await count()).toEqual(before);
		// The daily job after it has nothing left to tell either.
		await syncMedalItems(player.userId);
		expect(await notes(player)).toEqual([]);
		expect(await posts(player)).toEqual([]);
	});
});

describe("a medal earned later", () => {
	test("is told once, however often the player is synced", async () => {
		const player = await makePlayer();
		await syncMedalItems(player.userId);
		await donate(player, 500);
		await syncMedalItems(player.userId);
		await syncMedalItems(player.userId);
		await syncMedalItems(player.userId, { source: "backfill" });
		expect(await notes(player)).toEqual([["donor-1"]]);
		expect(await posts(player)).toEqual([["donor-1"]]);
		const note = await NotificationModel.findOne({
			recipientId: player.userId,
		}).lean();
		expect(note).toMatchObject({
			message: "You earned the medal Donor I.",
			payload: { href: "/inventory/medals?medal=donor-1" },
			title: "New medal",
		});
	});

	test("two syncs at once tell it once", async () => {
		const player = await makePlayer();
		await syncMedalItems(player.userId);
		await donate(player, 500);
		const runs = await Promise.all([
			syncMedalItems(player.userId),
			syncMedalItems(player.userId),
		]);
		expect(runs.reduce((sum, run) => sum + run.granted, 0)).toBe(1);
		expect(await notes(player)).toEqual([["donor-1"]]);
		expect(await posts(player)).toEqual([["donor-1"]]);
	});

	test("medals earned together share one note and one entry", async () => {
		const player = await makePlayer();
		await syncMedalItems(player.userId);
		await donate(player, 5000);
		await syncMedalItems(player.userId);
		const together = ["donor-1", "donor-2", "donor-3"];
		expect(await notes(player)).toEqual([together]);
		expect(await posts(player)).toEqual([together]);
	});

	test.each([
		["a private inventory", { privateInventory: true }],
		["medals switched off in the feed", { feedMedals: false }],
	])("with %s only the player is told", async (_, settings) => {
		const player = await makePlayer({ settings });
		await syncMedalItems(player.userId);
		await donate(player, 500);
		await syncMedalItems(player.userId);
		expect(await notes(player)).toEqual([["donor-1"]]);
		expect(await posts(player)).toEqual([]);
	});

	test("switched back on, an old medal does not come after all", async () => {
		const player = await makePlayer({ settings: { feedMedals: false } });
		await syncMedalItems(player.userId);
		await donate(player, 500);
		await syncMedalItems(player.userId);
		await ProfileModel.updateOne(
			{ userId: player.userId },
			{ $set: { "settings.feedMedals": true } }
		);
		await syncMedalItems(player.userId);
		expect(await posts(player)).toEqual([]);
	});
});

describe("the words", () => {
	const named = (id: string) => {
		const def = medalItemDef(id);
		if (!def) {
			throw new Error(`no medal ${id}`);
		}
		return announcedName(def);
	};

	test("two medals of one season have names of their own", () => {
		expect(named("season-end-top10")).toBe("Season Top 10");
		expect(named("season-rank-silver")).toBe("Silver Top 10");
		expect(named("donor-1")).toBe("Donor I");
	});

	test("one medal links to itself, several to the medals page", () => {
		expect(medalNews([{ id: "donor-1", name: "Donor I" }])).toEqual({
			href: "/inventory/medals?medal=donor-1",
			message: "You earned the medal Donor I.",
			title: "New medal",
		});
		const several = medalNews([
			{ id: "donor-1", name: "Donor I" },
			{ id: "donor-2", name: "Donor II" },
		]);
		expect(several).toMatchObject({
			href: "/inventory/medals",
			title: "New medals",
		});
		expect(several.message).toStartWith("You earned 2 medals: ");
	});
});

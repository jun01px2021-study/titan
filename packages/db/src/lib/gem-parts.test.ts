// The two parts of a gem balance (#524): which gems can be withdrawn, what
// spending, withdrawing and refunds take or give back, and how a balance from
// before the split is counted. Against a real replica set (own database).
import { afterAll, beforeAll, describe, expect, test } from "bun:test";

import { createDb, mongoose } from "../index";
import { LedgerEntryModel, ProfileModel } from "../models/core";
import { testDatabaseUrl } from "../testing";
import {
	GEM_WITHDRAWAL,
	isWithdrawableSource,
	withdrawableGemsOf,
} from "./gem-parts";
import { withTransaction } from "./tx";
import { applyDeltas, InsufficientFunds } from "./wallet";

const DATABASE_URL = testDatabaseUrl(
	"db_gem_parts",
	process.env.DB_TEST_DATABASE_URL
);

const dropTestDb = async () => {
	const { name } = mongoose.connection;
	if (!name.startsWith("hype_test")) {
		throw new Error(`Refusing to drop non-test database ${name}`);
	}
	await mongoose.connection.dropDatabase();
};

const { ObjectId } = mongoose.Types;
type Oid = mongoose.Types.ObjectId;

let seq = 0;
/** A player whose balance is already split. */
async function makePlayer(gems = 0, gemsWithdrawable = 0): Promise<Oid> {
	seq += 1;
	const userId = new ObjectId();
	await ProfileModel.create({
		gems,
		gemsWithdrawable,
		steamId: String(76_561_197_960_265_728n + BigInt(seq)),
		userId,
	});
	return userId;
}

/** A player from before the split, whose gems the ledger rows explain. */
async function makeOldPlayer(
	rows: { delta: number; reason: string; refId?: string }[],
	opening = 0
): Promise<Oid> {
	const userId = new ObjectId();
	let gems = opening;
	const start = Date.now() - 1_000_000;
	const docs = rows.map((row, i) => {
		gems += row.delta;
		return {
			...row,
			balanceAfter: gems,
			createdAt: new Date(start + i * 1000),
			currency: "gems",
			refType: row.refId ? "ExchangeOrder" : undefined,
			userId,
		};
	});
	seq += 1;
	await ProfileModel.create({
		gems,
		steamId: String(76_561_197_960_265_728n + BigInt(seq)),
		userId,
	});
	await LedgerEntryModel.insertMany(docs);
	return userId;
}

const orderRef = () => ({ id: new ObjectId(), type: "ExchangeOrder" });

const move = (
	userId: Oid,
	gems: number,
	reason: string,
	options: {
		meta?: Record<string, unknown>;
		ref?: { id: Oid; type: string };
	} = {}
) => applyDeltas(userId, { gems }, { reason, ...options });

/** [all gems, the part that can be withdrawn], as stored. */
const partsOf = async (userId: Oid) => {
	const profile = await ProfileModel.findOne({ userId }).lean();
	return [profile?.gems, profile?.gemsWithdrawable];
};

/** What each ledger row did to the withdrawable part, oldest first. */
const sharesOf = async (userId: Oid) =>
	(await LedgerEntryModel.find({ userId }).sort({ _id: 1 }).lean()).map(
		(row) => row.gemsWithdrawable
	);

beforeAll(async () => {
	await createDb({ DATABASE_URL }, { autoCreate: false, autoIndex: false });
	await dropTestDb();
	await Promise.all([
		ProfileModel.createIndexes(),
		LedgerEntryModel.createIndexes(),
	]);
}, 120_000);

afterAll(async () => {
	await dropTestDb();
	await mongoose.disconnect();
});

describe("where gems come from", () => {
	test("gems bought with TF2 items or earned by playing can be withdrawn", () => {
		for (const reason of [
			"exchange.bot-gems",
			"exchange.buy",
			"game:levelUp",
			"game:loot:boss",
			"game:playtime",
			"season.reward",
			"game:challenges.winRun",
			"site:challenges.winRun",
		]) {
			expect([reason, isWithdrawableSource(reason)]).toEqual([reason, true]);
		}
	});

	test("gems bought by card, from players, chance games and unknown sources cannot", () => {
		for (const reason of [
			"exchange.card-gems",
			"market.buyorder.fill",
			"market.listing.buy",
			"market.listing.trade",
			"trade.receive",
			"casino.safe.bonus",
			"casino.safe.unlocked",
			"exchange.staff-gems",
			"game:casino.expire",
			"game:loot:pinata",
			"site:loot:pinata",
			"arcade",
			"something.new",
		]) {
			expect([reason, isWithdrawableSource(reason)]).toEqual([reason, false]);
		}
	});

	test("each goes to its own part of the balance", async () => {
		const userId = await makePlayer();
		await move(userId, 500, "exchange.buy");
		await move(userId, 300, "trade.receive");
		expect(await partsOf(userId)).toEqual([800, 500]);
		expect(await sharesOf(userId)).toEqual([500, 0]);
	});
});

describe("spending and withdrawing", () => {
	test("spending takes the gems that cannot be withdrawn first", async () => {
		const userId = await makePlayer(1000, 600);
		await move(userId, -300, "shop.purchase");
		expect(await partsOf(userId)).toEqual([700, 600]);
		await move(userId, -300, "shop.purchase");
		expect(await partsOf(userId)).toEqual([400, 400]);
		expect(await sharesOf(userId)).toEqual([0, -200]);
	});

	test("a withdrawal takes only gems that can be withdrawn", async () => {
		const userId = await makePlayer(1000, 600);
		await move(userId, -400, GEM_WITHDRAWAL);
		expect(await partsOf(userId)).toEqual([600, 200]);
		const refused = await move(userId, -201, GEM_WITHDRAWAL).catch(
			(error: unknown) => error
		);
		expect(refused).toBeInstanceOf(InsufficientFunds);
		expect(refused).toMatchObject({ currency: "gems", required: 201 });
		expect(await partsOf(userId)).toEqual([600, 200]);
		expect(await sharesOf(userId)).toEqual([-400]);
	});

	test("two withdrawals at once cannot take the same gems", async () => {
		const userId = await makePlayer(2000, 1000);
		const results = await Promise.allSettled([
			move(userId, -1000, GEM_WITHDRAWAL),
			move(userId, -1000, GEM_WITHDRAWAL),
		]);
		expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
		expect(await partsOf(userId)).toEqual([1000, 0]);
	}, 30_000);

	test("a withdrawal and a purchase at once keep both parts right", async () => {
		const userId = await makePlayer(1500, 1000);
		await Promise.all([
			move(userId, -1000, GEM_WITHDRAWAL),
			move(userId, -500, "shop.purchase"),
		]);
		expect(await partsOf(userId)).toEqual([0, 0]);
	}, 30_000);

	test("a change of another currency leaves the parts alone", async () => {
		const userId = await makePlayer(100, 40);
		await applyDeltas(userId, { credits: 5 }, { reason: "exchange.sell" });
		expect(await partsOf(userId)).toEqual([100, 40]);
		expect(await sharesOf(userId)).toEqual([undefined]);
	});

	test("a reversed Steam trade takes the bought gems back first", async () => {
		const userId = await makePlayer(1000, 600);
		await move(userId, -500, "exchange.bot-reversed");
		expect(await partsOf(userId)).toEqual([500, 100]);
		await move(userId, -300, "exchange.bot-reversed");
		expect(await partsOf(userId)).toEqual([200, 0]);
	});

	test("a refunded card payment leaves the gems that can be withdrawn", async () => {
		const userId = await makePlayer(1000, 400);
		await move(userId, 600, "exchange.card-gems");
		expect(await partsOf(userId)).toEqual([1600, 400]);
		await move(userId, -600, "exchange.card-refunded");
		expect(await partsOf(userId)).toEqual([1000, 400]);
		expect(await sharesOf(userId)).toEqual([0, 0]);
	});
});

describe("refunds", () => {
	test("a withdrawal given back can be withdrawn again", async () => {
		const userId = await makePlayer(1000, 600);
		const ref = orderRef();
		await move(userId, -600, GEM_WITHDRAWAL, { ref });
		await move(userId, 600, "exchange.cancel", { ref });
		expect(await partsOf(userId)).toEqual([1000, 600]);
	});

	test("a store order puts the gems back in the parts that paid", async () => {
		const userId = await makePlayer(1000, 600);
		const purchase = { id: new ObjectId(), type: "ShopPurchase" };
		await move(userId, -700, "supply.order", { ref: purchase });
		expect(await partsOf(userId)).toEqual([300, 300]);
		await move(userId, 700, "supply.cancel", {
			meta: { purchaseId: String(purchase.id) },
			ref: { id: new ObjectId(), type: "SupplyOrder" },
		});
		expect(await partsOf(userId)).toEqual([1000, 600]);
	});

	test("a refund without a known payment is for spending here", async () => {
		const userId = await makePlayer();
		await move(userId, 500, "exchange.refund", { ref: orderRef() });
		await move(userId, 200, "supply.refund");
		expect(await partsOf(userId)).toEqual([700, 0]);
	});

	test("a payment is given back once, never more", async () => {
		const userId = await makePlayer(1000, 600);
		const ref = orderRef();
		await move(userId, -600, GEM_WITHDRAWAL, { ref });
		await move(userId, 400, "exchange.refund", { ref });
		await move(userId, 600, "exchange.refund", { ref });
		expect(await partsOf(userId)).toEqual([1400, 600]);
	});
});

describe("balances from before the split", () => {
	test("are counted from the ledger, unknown gems stay here", async () => {
		const userId = await makeOldPlayer(
			[
				{ delta: 400, reason: "exchange.buy" },
				{ delta: 300, reason: "trade.receive" },
				{ delta: -350, reason: "shop.purchase" },
			],
			100
		);
		expect((await withdrawableGemsOf([userId])).get(String(userId))).toBe(400);
		await move(userId, 50, "game:playtime");
		expect(await partsOf(userId)).toEqual([500, 450]);
	});

	test("a balance without ledger rows cannot be withdrawn", async () => {
		const userId = await makeOldPlayer([], 5000);
		await expect(move(userId, -1, GEM_WITHDRAWAL)).rejects.toBeInstanceOf(
			InsufficientFunds
		);
		await move(userId, -1000, "shop.purchase");
		expect(await partsOf(userId)).toEqual([4000, 0]);
	});

	test("the fee of a rejected event goes back to the part that paid", async () => {
		const userId = await makePlayer(100, 80);
		const ref = { id: new ObjectId(), type: "Event" };
		await move(userId, -100, "event.create", { ref });
		expect(await partsOf(userId)).toEqual([0, 0]);
		await move(userId, 100, "event.refund", { ref });
		expect(await partsOf(userId)).toEqual([100, 80]);
	});

	test("the refund of an old order goes back where it came from", async () => {
		const { id, type } = orderRef();
		const userId = await makeOldPlayer(
			[
				{ delta: 1000, reason: "exchange.buy" },
				{ delta: -700, reason: GEM_WITHDRAWAL, refId: String(id) },
			],
			200
		);
		await move(userId, 700, "exchange.refund", { ref: { id, type } });
		expect(await partsOf(userId)).toEqual([1200, 1000]);
	});
});

describe("reading several players", () => {
	test("gives each one's part, also inside a transaction", async () => {
		const split = await makePlayer(900, 250);
		const old = await makeOldPlayer([{ delta: 70, reason: "exchange.buy" }]);
		const nobody = new ObjectId();
		const read = await withTransaction(async (session) => {
			await applyDeltas(
				split,
				{ gems: -50 },
				{ reason: GEM_WITHDRAWAL, session }
			);
			return withdrawableGemsOf([split, String(old), nobody], session);
		});
		expect([...read].sort((a, b) => b[1] - a[1])).toEqual([
			[String(split), 200],
			[String(old), 70],
		]);
	});
});

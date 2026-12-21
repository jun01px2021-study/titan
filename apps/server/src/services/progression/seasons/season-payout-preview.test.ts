// The payout dry run of a running season (#753, ./payout-preview.ts): ranked
// like the freeze, skips like the payout, and it never pays or writes.
import { beforeEach, describe, expect, test } from "bun:test";
import { SEASON_REWARD_TIERS } from "@hype/contracts/season-rewards";
import {
	LedgerEntryModel,
	type mongoose,
	SeasonRewardModel,
	StoreItemModel,
	UserModel,
} from "@hype/db";

import { seasonPayouts } from "./payouts";
import {
	give,
	makePlayer,
	NOV_2026,
	setupSeasonsDatabase,
} from "./seasons.fixtures";

setupSeasonsDatabase();

const CHESTS = [
	{ legacyId: 2518, name: "Legendary Chest", quality: "legendary" },
	{ legacyId: 2517, name: "Epic Chest", quality: "epic" },
	{ legacyId: 2516, name: "Rare Chest", quality: "rare" },
	{ legacyId: 2515, name: "Uncommon Chest", quality: "uncommon" },
];

interface Player {
	steamId: string;
	userId: mongoose.Types.ObjectId;
}

async function account(user: Record<string, unknown> = {}): Promise<Player> {
	const p = await makePlayer();
	await UserModel.create({
		_id: p.userId,
		email: `${p.steamId}@steam.invalid`,
		name: `user-${p.steamId}`,
		steamId: p.steamId,
		...user,
	});
	return p;
}

describe("season payout preview", () => {
	beforeEach(async () => {
		await Promise.all([
			UserModel.deleteMany({}),
			StoreItemModel.deleteMany({}),
		]);
		await StoreItemModel.create(CHESTS.map((c) => ({ ...c, type: "chest" })));
	});

	test("a running season shows who would be paid, and pays nobody", async () => {
		const a = await account();
		const b = await account();
		const tied = await account();
		const banned = await account({ banned: true });
		const left = await account({ seasonExcluded: true });
		await give(a, 9000);
		await give(left, 8000);
		await give(b, 5000);
		await give(tied, 5000);
		await give(banned, 4000);

		const res = await seasonPayouts(1, NOV_2026);
		expect(res?.season.status).toBe("active");
		expect(res?.preview).toEqual({ chestsReady: true });
		// The left-out account has no place: b and the tie move up to 2.
		expect(
			res?.items.map((i) => [i.player.steamId, i.rank, i.status, i.skip])
		).toEqual([
			[a.steamId, 1, "paid", null],
			[b.steamId, 2, "paid", null],
			[tied.steamId, 2, "paid", null],
			[banned.steamId, 4, "skipped", "banned"],
		]);
		const [first, second] = SEASON_REWARD_TIERS;
		expect(res?.items[0]?.reward?.gems).toBe(first?.gems);
		expect(res?.items[2]?.reward?.gems).toBe(second?.gems);
		expect(res?.totals.paid).toBe(3);
		expect(res?.totals.gems).toBe((first?.gems ?? 0) + 2 * (second?.gems ?? 0));
		// A dry run: nothing recorded, nothing paid.
		expect(await SeasonRewardModel.countDocuments({})).toBe(0);
		expect(await LedgerEntryModel.countDocuments({})).toBe(0);
	});

	test("a missing reward chest shows before the end date", async () => {
		await StoreItemModel.deleteMany({ legacyId: 2518 });
		const a = await account();
		await give(a, 1000);
		const res = await seasonPayouts(1, NOV_2026);
		expect(res?.preview).toEqual({ chestsReady: false });
		expect(res?.items).toHaveLength(1);
	});
});

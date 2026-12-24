// Titanium rows of the drops feed written before Iconic existed (#299) have
// the place Iconic has now: they move up once, and an Iconic row stays. The
// feed's "or higher" filter then finds each under its own rarity.
import { expect, test } from "bun:test";
import { qualityRankOf } from "@hype/contracts/item-history";
import { ItemDropModel } from "@hype/db";

import { fixTitaniumDropRanks } from "./drop-ranks";
import { listDrops } from "./drops-views";
import {
	makePlayer,
	makeStoreItem,
	type Player,
	setupHistoryDb,
} from "./history-test-helpers";

setupHistoryDb();

async function feedRow(player: Player, quality: string, qualityRank: number) {
	const item = await makeStoreItem({ name: `${quality} Hat`, quality });
	await ItemDropModel.create({
		how: "reward",
		itemId: item._id,
		notable: true,
		quality,
		qualityRank,
		steamId: player.steamId,
		userId: player.userId,
	});
}

const rankOf = async (quality: string) =>
	(await ItemDropModel.findOne({ quality }).lean())?.qualityRank;

test("old Titanium rows move above Iconic, once", async () => {
	const player = await makePlayer("lucky");
	await feedRow(player, "Titanium", qualityRankOf("Iconic"));
	await feedRow(player, "Iconic", qualityRankOf("Iconic"));
	expect(
		(await listDrops({ quality: "Titanium" }, { limit: 9 })).items
	).toEqual([]);

	expect(await fixTitaniumDropRanks()).toBe(1);
	expect(await rankOf("Titanium")).toBe(qualityRankOf("Titanium"));
	expect(await rankOf("Iconic")).toBe(qualityRankOf("Iconic"));
	const { items } = await listDrops({ quality: "Titanium" }, { limit: 9 });
	expect(items).toHaveLength(1);

	expect(await fixTitaniumDropRanks()).toBe(0);
});

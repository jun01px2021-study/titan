// Every season has its own battle pass (#532): a normal battle pass campaign
// (`Campaign`, its reward track and the players' progress stay the one battle
// pass system) that belongs to a season by `seasonNumber`.
//
// Run by the `season-pass` job. It opens the running season's pass once, with
// the season's name and dates and a track of 50 levels, one chest each; the
// unique `seasonNumber` and the transaction make a repeated run, or two at
// once, end with one pass. Afterwards it only keeps the dates equal to the
// season's (staff can move a season's end, #872), so what staff change on the
// pass (rewards, name, picture, on or off) stays.
//
// The rewards are bounded: one level-up chest per level, paid once per player
// and level by the battle pass itself (../../game/quests-law/battlepass.ts).
import {
	BattlepassRewardModel,
	CampaignModel,
	type mongoose,
	SeasonModel,
	StoreItemModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import { CHEST_ITEM_IDS, type ChestRarity } from "../../game/economy/levelup";
import type { SeasonWindow } from "./clock";
import { seasonAtTime } from "./seasons";

type Id = mongoose.Types.ObjectId;

/** Levels of a season's pass; the flair earned by pass level ends here too. */
export const SEASON_PASS_LEVELS = 50;

export const seasonPassSlug = (number: number): string => `season-${number}`;

/** The chest of one level, on the scale of the level-up chests. */
export function seasonPassChest(level: number): ChestRarity {
	if (level === SEASON_PASS_LEVELS) {
		return "Legendary";
	}
	if (level === SEASON_PASS_LEVELS / 2) {
		return "Epic";
	}
	if (level % 10 === 0) {
		return "Rare";
	}
	return level % 2 === 0 ? "Uncommon" : "Common";
}

/** The chest items by rarity, and the legacy ids this database lacks. */
async function passChests(): Promise<{
	items: Map<ChestRarity, Id>;
	missing: number[];
}> {
	const rarities = Object.keys(CHEST_ITEM_IDS) as ChestRarity[];
	const rows = await StoreItemModel.find(
		{ legacyId: { $in: Object.values(CHEST_ITEM_IDS) } },
		{ legacyId: 1 }
	).lean<{ _id: Id; legacyId: number }[]>();
	const byLegacyId = new Map(rows.map((r) => [r.legacyId, r._id]));
	const items = new Map<ChestRarity, Id>();
	const missing: number[] = [];
	for (const rarity of rarities) {
		const id = byLegacyId.get(CHEST_ITEM_IDS[rarity]);
		if (id) {
			items.set(rarity, id);
		} else {
			missing.push(CHEST_ITEM_IDS[rarity]);
		}
	}
	return { items, missing };
}

/** Open a season's pass with its whole track. False when it is there already. */
async function openPass(
	season: SeasonWindow,
	chests: Map<ChestRarity, Id>
): Promise<boolean> {
	const levels = Array.from({ length: SEASON_PASS_LEVELS }, (_, i) => i + 1);
	try {
		await withTransaction(async (session) => {
			const [pass] = await CampaignModel.create(
				[
					{
						enabled: true,
						endsAt: season.endsAt,
						name: season.name,
						seasonNumber: season.number,
						slug: seasonPassSlug(season.number),
						startsAt: season.startsAt,
					},
				],
				{ session }
			);
			await BattlepassRewardModel.insertMany(
				levels.map((level) => ({
					campaignId: pass?._id,
					itemId: chests.get(seasonPassChest(level)),
					level,
				})),
				{ session }
			);
		});
		return true;
	} catch (error) {
		if (isDuplicateKeyError(error)) {
			return false;
		}
		throw error;
	}
}

/** Give every season pass the dates of its season. Returns the seasons moved. */
async function followSeasons(): Promise<number[]> {
	const passes = await CampaignModel.find(
		{ seasonNumber: { $gte: 1 } },
		{ endsAt: 1, seasonNumber: 1, startsAt: 1 }
	).lean<{ _id: Id; endsAt: Date; seasonNumber: number; startsAt: Date }[]>();
	const seasons = await SeasonModel.find(
		{ number: { $in: passes.map((p) => p.seasonNumber) } },
		{ endsAt: 1, number: 1, startsAt: 1 }
	).lean<{ endsAt: Date; number: number; startsAt: Date }[]>();
	const byNumber = new Map(seasons.map((s) => [s.number, s]));
	const moved: number[] = [];
	for (const pass of passes) {
		const season = byNumber.get(pass.seasonNumber);
		if (
			!season ||
			(season.endsAt.getTime() === pass.endsAt.getTime() &&
				season.startsAt.getTime() === pass.startsAt.getTime())
		) {
			continue;
		}
		// biome-ignore lint/performance/noAwaitInLoops: at most the season that was just moved
		await CampaignModel.updateOne(
			{ _id: pass._id },
			{ $set: { endsAt: season.endsAt, startsAt: season.startsAt } }
		);
		moved.push(pass.seasonNumber);
	}
	return moved;
}

export interface SeasonPassSync {
	/** The season whose pass this run opened. */
	created: number | null;
	/** Chest items (legacy ids) this database lacks: the pass waits for them. */
	missing: number[];
	/** Seasons whose pass got new dates. */
	moved: number[];
}

/** Open the pass of the season running at `now`, and move the ones that need it. */
export async function syncSeasonPasses(now: Date): Promise<SeasonPassSync> {
	const moved = await followSeasons();
	const season = await seasonAtTime(now);
	if (
		!season ||
		(await CampaignModel.exists({
			$or: [
				{ seasonNumber: season.number },
				// Staff made one by hand for this season: theirs stays the pass.
				{ slug: seasonPassSlug(season.number) },
			],
		}))
	) {
		return { created: null, missing: [], moved };
	}
	const { items, missing } = await passChests();
	if (missing.length > 0) {
		return { created: null, missing, moved };
	}
	const created = await openPass(season, items);
	return { created: created ? season.number : null, missing: [], moved };
}

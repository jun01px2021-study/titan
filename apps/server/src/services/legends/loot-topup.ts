// The one-time top-up of legend loot (#1779): some legends (III and IV, and
// any that fell before the new amounts were live) still paid a few dollars.
// Everyone who was paid then gets the difference to the amounts by damage
// place (LEGEND_LOOT_PLACES), once: the credits less the share they had, the
// place's crate, the legend's own card if their roll was not that card, and
// the place's rolls. The roll they had counts as one of them, unless it was
// the card, or credits or gems for a named place. Place, damage and luck are
// read from the stored row, so nobody's place changes. Nothing is taken back.
//
// Exactly once per player and legend: the grants, the notification and the
// player's own loot row (`defeat-topup`, unique per boss and player) are one
// transaction, so a second run finds the row or loses on the index and pays
// nothing. A marker in `data_migrations` stops the job when nobody is left.
import {
	LEGEND_LOOT_REST,
	legendLootPlace,
} from "@hype/contracts/legends-loot";
import {
	LegendBossModel,
	LegendLootModel,
	LegendLootRunModel,
	mongoose,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { randomHex } from "@hype/db/lib/fair";
import { withTransaction } from "@hype/db/lib/tx";

import { rewardPayload } from "../core/notification-rewards";
import { notify } from "../core/notifications";
import { logGameError } from "../game/core/log";
import {
	dropsText,
	finalBlowText,
	giveDrops,
	LEGEND_LOOT_TOPUP,
	LOOT_BOSS,
	type LootBoss,
} from "./loot-grant";
import {
	bestFirst,
	dropReward,
	type LootDrop,
	resolveDrop,
} from "./loot-items";
import {
	defeatCredits,
	ownCard,
	type RolledDrop,
	rollExtras,
	seededRng,
	sureCrate,
} from "./loot-roll";
import { LEGENDS_PAGE, legendTitle } from "./news";

type Id = mongoose.Types.ObjectId;

/** `data_migrations` marker of the job. */
export const LOOT_TOPUP_ID = "legend-loot-topup-1779";

/** The season with legends that fell on the old amounts. */
const TOPUP_SEASON = 1;
/** An old payout: the credits share, then one roll. A new one has more. */
const OLD_DROPS = 2;

/** The stored defeat row of one player. */
interface PaidRow {
	damage: number;
	drops: LootDrop[];
	luck: number;
	rank: number;
	steamId: string;
	userId: Id;
}

export interface LootTopupReport {
	/** Credits paid by this run, in cents. */
	credits: number;
	/** False while someone is still to be paid: the next run tries again. */
	done: boolean;
	failed: number;
	/** Items and crates given by this run. */
	items: number;
	paid: number;
}

const creditsIn = (drops: readonly LootDrop[]): number =>
	drops.reduce(
		(sum, drop) => sum + (drop.kind === "credits" ? (drop.amount ?? 0) : 0),
		0
	);

/** Whether the one roll of an old payout is one of the place's new rolls. */
const rollCounts = (kind: LootDrop["kind"], named: boolean): boolean =>
	kind !== "card" && !(named && (kind === "credits" || kind === "gems"));

/**
 * What a player is still owed, or null when their row already pays the new
 * amounts. The old payout stored its credits share first, then its one roll.
 */
export function topupRolls(
	slot: number,
	row: Pick<PaidRow, "damage" | "drops" | "luck" | "rank">,
	finalBlow: boolean,
	rng: () => number
): RolledDrop[] | null {
	const [share, roll] = row.drops;
	if (row.drops.length !== OLD_DROPS || share?.kind !== "credits" || !roll) {
		return null;
	}
	const owed = defeatCredits(slot, { ...row, finalBlow }) - (share.amount ?? 0);
	if (owed <= 0) {
		return null;
	}
	const place = legendLootPlace(row.rank);
	const rolls = place?.rolls ?? LEGEND_LOOT_REST.rolls;
	const had = rollCounts(roll.kind, place !== null) ? 1 : 0;
	return [
		{ amount: owed, kind: "credits", tier: 0 },
		...sureCrate(row.rank),
		...(roll.kind === "card" ? [] : [ownCard(slot)]),
		...rollExtras(slot, row, rng, rolls - had),
	];
}

/** Pay one player the difference; null when there is nothing (left) to pay. */
async function topUpOne(
	boss: LootBoss,
	row: PaidRow,
	now: Date
): Promise<LootDrop[] | null> {
	return await withTransaction(async (session) => {
		const paid = await LegendLootModel.exists({
			bossId: boss._id,
			life: LEGEND_LOOT_TOPUP,
			steamId: row.steamId,
		}).session(session);
		if (paid) {
			return null;
		}
		const seed = randomHex(16);
		const rng = seededRng(seed);
		const finalBlow = boss.finalBlow?.steamId === row.steamId;
		const rolled = topupRolls(boss.slot, row, finalBlow, rng);
		if (!rolled) {
			return null;
		}
		const resolved: LootDrop[] = [];
		for (const drop of rolled) {
			// biome-ignore lint/performance/noAwaitInLoops: the seeded picks must stay in order
			resolved.push(await resolveDrop(drop, rng, session));
		}
		const drops = bestFirst(resolved);
		const owner = { steamId: row.steamId, userId: row.userId };
		await giveDrops(owner, drops, boss._id, session);
		await LegendLootModel.create(
			[
				{
					bossId: boss._id,
					capKey: LEGEND_LOOT_TOPUP,
					damage: row.damage,
					day: now.toISOString().slice(0, 10),
					drops,
					life: LEGEND_LOOT_TOPUP,
					luck: row.luck,
					moment: "defeat",
					rank: row.rank,
					season: boss.season,
					seed,
					slot: boss.slot,
					...owner,
				},
			],
			{ session }
		);
		const place = `${legendTitle(boss)} paid too little when it fell. You were #${row.rank}, so here is the rest`;
		const blow = finalBlowText(finalBlow);
		await notify(
			{
				href: LEGENDS_PAGE,
				message: `${place}: ${dropsText(drops)}.${blow}`,
				payload: rewardPayload(drops.map(dropReward), `${place}.${blow}`),
				recipientId: row.userId,
				title: "More legend loot",
				type: "legends.loot",
			},
			session
		);
		return drops;
	});
}

/** The top-up of one legend to everyone who has not had it. */
async function topUpBoss(
	boss: LootBoss,
	now: Date
): Promise<Omit<LootTopupReport, "done">> {
	const had = await LegendLootModel.distinct("steamId", {
		bossId: boss._id,
		life: LEGEND_LOOT_TOPUP,
	});
	const rows = await LegendLootModel.find(
		{ bossId: boss._id, life: "defeat", steamId: { $nin: had } },
		{ _id: 0, damage: 1, drops: 1, luck: 1, rank: 1, steamId: 1, userId: 1 }
	)
		.sort({ rank: 1 })
		.lean<PaidRow[]>();
	const report = { credits: 0, failed: 0, items: 0, paid: 0 };
	for (const row of rows) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one player per transaction
			const drops = await topUpOne(boss, row, now);
			if (drops) {
				report.credits += creditsIn(drops);
				report.items += drops.filter((drop) => drop.itemId).length;
				report.paid += 1;
			}
		} catch (error) {
			if (!isDuplicateKeyError(error)) {
				report.failed += 1;
				logGameError("[legends] loot top-up failed", error);
			}
		}
	}
	return report;
}

/**
 * The top-up of every legend that fell on the old amounts, once: part of the
 * `legends-loot` job. Waits until the own loot of every fallen legend went
 * out. Null: the marker says it is done, or there is nothing to do yet.
 */
export async function topUpDefeatLootOnce(
	now: Date = new Date()
): Promise<LootTopupReport | null> {
	const markers = mongoose.connection.collection<{
		_id: string;
		at: Date;
	}>("data_migrations");
	if (await markers.findOne({ _id: LOOT_TOPUP_ID })) {
		return null;
	}
	const bosses = await LegendBossModel.find(
		{ beatenAt: { $ne: null }, season: TOPUP_SEASON },
		LOOT_BOSS
	)
		.sort({ slot: 1 })
		.lean<LootBoss[]>();
	const settled = await LegendLootRunModel.countDocuments({
		bossId: { $in: bosses.map((boss) => boss._id) },
		doneAt: { $ne: null },
	});
	if (bosses.length === 0 || settled < bosses.length) {
		return null;
	}
	const report: LootTopupReport = {
		credits: 0,
		done: false,
		failed: 0,
		items: 0,
		paid: 0,
	};
	for (const boss of bosses) {
		// biome-ignore lint/performance/noAwaitInLoops: one legend at a time
		const one = await topUpBoss(boss, now);
		report.credits += one.credits;
		report.failed += one.failed;
		report.items += one.items;
		report.paid += one.paid;
	}
	report.done = report.failed === 0;
	if (report.done) {
		await markers.updateOne(
			{ _id: LOOT_TOPUP_ID },
			{ $setOnInsert: { at: now } },
			{ upsert: true }
		);
	}
	return report;
}

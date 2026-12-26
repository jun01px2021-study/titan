// Legend loot (#863) when a legend is beaten: everyone with at least the
// floor of damage on it (legendLootFloor: 1,000, or 0.02% of a bigger pool)
// gets the credits, crate and extra rolls of their damage place, plus the
// legend's own card (#1779, LEGEND_LOOT_PLACES and loot-roll.ts); the final
// blow pays more on top. Damage is read from legends_damage, the player's
// total on the legend.
//
// Exactly once per player and boss: each player is paid in their own
// transaction that also inserts their LegendLoot row ("defeat"), unique per
// boss and player, so a second run (the job, a retry, two processes) finds
// the row or loses on the index and pays nothing. A boss is marked done
// (LegendLootRun) only when nobody failed; the `legends-loot` job retries the
// rest every few minutes. That job is also the catch-up for legends beaten
// before loot existed.
import type { ItemSource } from "@hype/contracts/item-source";
import {
	LEGEND_LOOT_FINAL_BLOW,
	legendLootFloor,
} from "@hype/contracts/legends-loot";
import {
	LegendBossModel,
	LegendDamageModel,
	LegendLootModel,
	LegendLootRunModel,
	type mongoose,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { randomHex } from "@hype/db/lib/fair";
import { withTransaction } from "@hype/db/lib/tx";
import { credit } from "@hype/db/lib/wallet";

import { rewardPayload } from "../core/notification-rewards";
import { notify } from "../core/notifications";
import { logGameError } from "../game/core/log";
import { rollEgg } from "../game/economy/egg-drops";
import { itemRefs, recordFound } from "../inventory/found";
import { grantItems } from "../inventory/items";
import {
	bestFirst,
	currencyName,
	dropName,
	dropReward,
	type LootDrop,
	resolveDrop,
} from "./loot-items";
import { lootShares, rollDefeat, type Share, seededRng } from "./loot-roll";
import { addWelcomeCredits } from "./loot-welcome";
import { LEGENDS_PAGE, legendTitle } from "./news";

type Id = mongoose.Types.ObjectId;

/** The boss fields a payout reads. */
export interface LootBoss {
	_id: Id;
	finalBlow?: { steamId?: string | null } | null;
	maxHealth: number;
	name: string;
	season: number;
	slot: number;
}

export const LOOT_BOSS = {
	finalBlow: 1,
	maxHealth: 1,
	name: 1,
	season: 1,
	slot: 1,
} as const;

/** Ledger reason of credits and gems paid outside a game event. */
export const LEGEND_LOOT_REASON = "legends.loot";

/** `life` and `capKey` of the one-time top-up's rows (loot-topup.ts). */
export const LEGEND_LOOT_TOPUP = "defeat-topup";

/** What the final blow paid, for the end of a notification. */
export const finalBlowText = (finalBlow: boolean): string =>
	finalBlow
		? ` Your final blow paid ${currencyName("credits", LEGEND_LOOT_FINAL_BLOW)} of it.`
		: "";

/** The plain list of drops for a notification ("Rare Crate, $2.00"). */
export const dropsText = (
	drops: readonly Parameters<typeof dropName>[0][]
): string => drops.map(dropName).join(", ");

/**
 * Give one player their drops, in the caller's transaction: items, cards and
 * crates through the item gateway (history, serial, drops feed), currency
 * through the wallet (ledger), then the found-items inbox.
 */
export async function giveDrops(
	owner: { steamId: string; userId: Id },
	drops: LootDrop[],
	{ _id: bossId, name }: Pick<LootBoss, "_id" | "name">,
	session: mongoose.ClientSession
): Promise<void> {
	const refs: ReturnType<typeof itemRefs> = [];
	const earned: ItemSource = { kind: "legend", name };
	for (const drop of drops) {
		if (drop.itemId) {
			// biome-ignore lint/performance/noAwaitInLoops: grants are ordered inside one transaction
			const [id] = await grantItems(owner, drop.itemId, 1, session, {
				cause: {
					activity: "legend",
					earned,
					// Everyone in the payout gets the legend's card (#1796).
					news: drop.kind !== "card",
					origin: "event",
					ref: { id: bossId, type: "LegendBoss" },
				},
			});
			drop.inventoryId = id ?? null;
			refs.push(...itemRefs(id ? [id] : [], drop.itemId));
		} else if (
			drop.amount &&
			(drop.kind === "credits" || drop.kind === "gems")
		) {
			await credit(owner.userId, drop.kind, drop.amount, {
				reason: LEGEND_LOOT_REASON,
				ref: { id: bossId, type: "LegendBoss" },
				session,
			});
		}
	}
	if (refs.length > 0) {
		// Silent: the loot notification below lists every drop at once.
		await recordFound(
			{
				earned,
				method: "reward",
				recipients: [{ refs, steamId: owner.steamId, userId: owner.userId }],
				silent: true,
			},
			session
		);
	}
}

/** Pay one player's defeat loot; false when it was already paid. */
async function payOne(
	boss: LootBoss,
	share: Share,
	userId: Id,
	now: Date
): Promise<boolean> {
	return await withTransaction(async (session) => {
		const paid = await LegendLootModel.exists({
			bossId: boss._id,
			life: "defeat",
			steamId: share.steamId,
		}).session(session);
		if (paid) {
			return false;
		}
		const seed = randomHex(16);
		const rng = seededRng(seed);
		const finalBlow = boss.finalBlow?.steamId === share.steamId;
		const rolls: LootDrop[] = [];
		for (const rolled of rollDefeat(boss.slot, { ...share, finalBlow }, rng)) {
			// biome-ignore lint/performance/noAwaitInLoops: the seeded picks must stay in order
			rolls.push(await resolveDrop(rolled, rng, session));
		}
		// A pet egg on top now and then (#2001).
		const egg = await rollEgg({ steamId: share.steamId }, "legendDefeat", {
			at: now,
			session,
		});
		if (egg) {
			rolls.push({
				amount: null,
				inventoryId: null,
				itemId: egg.itemId,
				kind: "item",
				name: egg.name,
				quality: egg.quality,
			});
		}
		const drops = bestFirst(rolls);
		await addWelcomeCredits(drops, userId, now, session);
		const owner = { steamId: share.steamId, userId };
		await giveDrops(owner, drops, boss, session);
		await LegendLootModel.create(
			[
				{
					bossId: boss._id,
					capKey: "defeat",
					damage: Math.floor(share.damage),
					day: now.toISOString().slice(0, 10),
					drops,
					life: "defeat",
					luck: share.luck,
					moment: "defeat",
					rank: share.rank,
					season: boss.season,
					seed,
					slot: boss.slot,
					steamId: share.steamId,
					userId,
				},
			],
			{ session }
		);
		const blow = finalBlowText(finalBlow);
		const place = `${legendTitle(boss)} fell. You were #${share.rank} with ${Math.floor(share.damage).toLocaleString("en-US")} damage`;
		await notify(
			{
				href: LEGENDS_PAGE,
				message: `${place} and got: ${dropsText(drops)}.${blow}`,
				payload: rewardPayload(drops.map(dropReward), `${place}.${blow}`),
				recipientId: userId,
				title: "Legend loot",
				type: "legends.loot",
			},
			session
		);
		return true;
	});
}

export interface DefeatLootResult {
	failed: number;
	paid: number;
	players: number;
}

/**
 * The defeat loot of one beaten boss to everyone not paid yet. Safe to run
 * twice, at the same time too: the unique row decides.
 */
export async function payDefeatLoot(
	bossId: Id,
	now: Date = new Date()
): Promise<DefeatLootResult> {
	const boss = await LegendBossModel.findOne(
		{ _id: bossId, beatenAt: { $ne: null } },
		LOOT_BOSS
	).lean<LootBoss>();
	if (!boss) {
		return { failed: 0, paid: 0, players: 0 };
	}
	const floor = legendLootFloor(boss.maxHealth);
	const rows = await LegendDamageModel.find(
		{ bossId, damage: { $gte: floor } },
		{ _id: 0, damage: 1, steamId: 1, userId: 1 }
	).lean<{ damage: number; steamId: string; userId: Id }[]>();
	const users = new Map(rows.map((r) => [r.steamId, r.userId]));
	const done = new Set(
		(
			await LegendLootModel.find(
				{ bossId, life: "defeat" },
				{ _id: 0, steamId: 1 }
			).lean<{ steamId: string }[]>()
		).map((r) => r.steamId)
	);
	const shares = lootShares(rows, floor);
	let paid = 0;
	let failed = 0;
	for (const share of shares) {
		const userId = users.get(share.steamId);
		if (done.has(share.steamId) || !userId) {
			continue;
		}
		try {
			// biome-ignore lint/performance/noAwaitInLoops: one player per transaction
			if (await payOne(boss, share, userId, now)) {
				paid += 1;
			}
		} catch (error) {
			if (!isDuplicateKeyError(error)) {
				failed += 1;
				logGameError("[legends] defeat loot failed", error);
			}
		}
	}
	await LegendLootRunModel.updateOne(
		{ bossId },
		{
			$set: {
				doneAt: failed === 0 ? now : null,
				failed,
				paid,
				players: shares.length,
			},
		},
		{ upsert: true }
	);
	return { failed, paid, players: shares.length };
}

/** Bosses with a payout running in this process (the hook and the job coalesce). */
const running = new Map<string, Promise<DefeatLootResult>>();

/**
 * Every beaten boss whose defeat loot is not done: the `legends-loot` job
 * (catch-up for legends beaten before loot shipped, and retries).
 */
export async function payPendingDefeatLoot(
	now: Date = new Date()
): Promise<{ bosses: number; failed: number; paid: number }> {
	const done = await LegendLootRunModel.find(
		{ doneAt: { $ne: null } },
		{ _id: 0, bossId: 1 }
	).lean<{ bossId: Id }[]>();
	const bosses = await LegendBossModel.find(
		{ _id: { $nin: done.map((d) => d.bossId) }, beatenAt: { $ne: null } },
		{ _id: 1 }
	).lean<{ _id: Id }[]>();
	let paid = 0;
	let failed = 0;
	for (const boss of bosses) {
		if (running.has(String(boss._id))) {
			continue;
		}
		// biome-ignore lint/performance/noAwaitInLoops: one boss at a time
		const res = await payDefeatLoot(boss._id, now);
		paid += res.paid;
		failed += res.failed;
	}
	return { bosses: bosses.length, failed, paid };
}

/**
 * Start the defeat loot of a boss that just fell without waiting for it (the
 * final blow's after-commit step must stay fast). Errors are logged; the job
 * pays whatever is left.
 */
export function startDefeatLoot(bossId: Id): void {
	const key = String(bossId);
	if (running.has(key)) {
		return;
	}
	const run = payDefeatLoot(bossId)
		.catch((error) => {
			logGameError("[legends] defeat loot run failed", error);
			return { failed: 1, paid: 0, players: 0 };
		})
		.finally(() => running.delete(key));
	running.set(key, run);
}

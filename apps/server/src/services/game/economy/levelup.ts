// Level-up rewards (legacy `Client_LevelUp` / `Client_DropChest`,
// `titan/progression/function.sp:11-650`), plugged into the reward kernel with
// `registerLevelUpHook`: the kernel detects the level-up while applying XP and
// calls this inside the same event transaction. Random 1.00–50.00 credits (fair
// RNG), a chest whose rarity depends on the level, and a Mystery Box during the
// birthday month. The plugin shows the panel/sounds from the
// `economy.levelReward` notice.
//
// Every level reached is paid (#1701): one large XP reward can cross many
// levels at once, and each of them pays its own credits and its own chest.
// The database steps do not grow with the jump: one wallet write, and one
// item grant per chest rarity. The player gets one notice with the total.
//
// Rebirth perks (#756, @hype/contracts/rebirth-perks): a higher credit floor
// and chest floor at the milestones, a chance for a chest one rarity up from
// R5, and the credit bonus the kernel adds to the "levelUp" grant. The notice
// carries `perkCents` and `perkChest` so the game can say what the perks gave.
import type { ItemSource } from "@hype/contracts/item-source";
import {
	LEVEL_UP_CENTS,
	perkChestRarity,
	type RebirthPerks,
	rebirthCreditBonus,
	rebirthPerks,
} from "@hype/contracts/rebirth-perks";
import { StoreItemModel } from "@hype/db";
import { randomInt } from "@hype/db/lib/fair";

import type { EventCtx } from "../core/registry";
import type { Reward } from "../core/rewards";
import type { ObjectId } from "../core/types";
import { localTime } from "./clock";

export type ChestRarity = "Common" | "Uncommon" | "Rare" | "Epic" | "Legendary";

/** Legacy chest item ids (`Item_Create(iClient, 870 | 2515..2518, ...)`). */
export const CHEST_ITEM_IDS: Readonly<Record<ChestRarity, number>> = {
	Common: 870,
	Epic: 2517,
	Legendary: 2518,
	Rare: 2516,
	Uncommon: 2515,
};

/** Legacy birthday (August) level-up bonus: Epic Mystery Box. */
export const BIRTHDAY_MYSTERY_BOX_ID = 2839;
const BIRTHDAY_MONTH = 8;

const RARE_LEVELS = new Set([10, 20, 30, 40, 60, 70, 80, 90]);

/** Chest rarity of a level (legacy modulo rules). */
export function chestRarity(level: number): ChestRarity {
	let l = level;
	if (l > 1000) {
		l %= 1000;
	}
	if (l > 100) {
		l %= 100;
	}
	if (l === 0) {
		return "Legendary";
	}
	if (l === 50) {
		return "Epic";
	}
	if (RARE_LEVELS.has(l)) {
		return "Rare";
	}
	return l % 2 === 0 ? "Uncommon" : "Common";
}

/**
 * Credits of a level-up: uniform 1.00–50.00 dollars (legacy
 * `GetRandomFloat(1.0, 50.0)`), from a higher floor at the rebirth milestones.
 */
export const levelUpCents = (minCents: number = LEVEL_UP_CENTS.min) =>
	randomInt(Math.min(minCents, LEVEL_UP_CENTS.max), LEVEL_UP_CENTS.max + 1);

/** The chest of a level-up after the rebirth perks (no roll without luck). */
export function levelUpChest(
	level: number,
	perks: Pick<RebirthPerks, "chestFloor" | "chestLuckPct">
): ChestRarity {
	const roll = perks.chestLuckPct > 0 ? randomInt(0, 100) : 100;
	return perkChestRarity(chestRarity(level), perks, roll);
}

/** What one level pays, before the rebirth credit bonus the kernel adds. */
export interface LevelPay {
	cents: number;
	chest: ChestRarity;
	level: number;
}

/**
 * The reward of every level reached between `from` and `to` (#1701), lowest
 * first. Level 1 pays nothing (legacy).
 */
export function levelUpPays(
	from: number,
	to: number,
	perks: RebirthPerks
): LevelPay[] {
	const pays: LevelPay[] = [];
	for (let level = Math.max(from + 1, 2); level <= to; level += 1) {
		pays.push({
			cents: levelUpCents(perks.levelUpMinCents),
			chest: levelUpChest(level, perks),
			level,
		});
	}
	return pays;
}

/** Highest rarity first, as the game lists the chests of a jump. */
const CHEST_ORDER: readonly ChestRarity[] = [
	"Legendary",
	"Epic",
	"Rare",
	"Uncommon",
	"Common",
];

/** The chests of `pays` per rarity, highest rarity first. */
export function chestCounts(
	pays: readonly Pick<LevelPay, "chest">[]
): { qty: number; rarity: ChestRarity }[] {
	return CHEST_ORDER.map((rarity) => ({
		qty: pays.filter((pay) => pay.chest === rarity).length,
		rarity,
	})).filter(({ qty }) => qty > 0);
}

/** The levels of `pays` a chest of this rarity is for (#1963). */
export const levelsOf = (
	pays: readonly Pick<LevelPay, "chest" | "level">[],
	rarity: ChestRarity
): ItemSource => ({
	kind: "level-up",
	numbers: pays.filter(({ chest }) => chest === rarity).map((p) => p.level),
});

/** The store items of `legacyIds` that exist, in one read. */
async function existingItems(ctx: EventCtx, legacyIds: readonly number[]) {
	const rows = await StoreItemModel.find(
		{ legacyId: { $in: legacyIds } },
		{ legacyId: 1, name: 1, quality: 1 },
		{ session: ctx.session }
	).lean<{ legacyId: number; name: string; quality?: string | null }[]>();
	return new Map(rows.map((row) => [row.legacyId, row]));
}

export async function grantLevelUpRewards(
	ctx: EventCtx,
	input: {
		from: number;
		rebirths?: number;
		steamId: string;
		to: number;
		userId: ObjectId;
	}
): Promise<void> {
	const perks = rebirthPerks(input.rebirths);
	const pays = levelUpPays(input.from, input.to, perks);
	if (pays.length === 0) {
		return;
	}
	const chests = chestCounts(pays);
	const birthday =
		localTime(ctx.occurredAt, ctx.server.region).month === BIRTHDAY_MONTH;
	const store = await existingItems(ctx, [
		...chests.map(({ rarity }) => CHEST_ITEM_IDS[rarity]),
		...(birthday ? [BIRTHDAY_MYSTERY_BOX_ID] : []),
	]);
	// One credits reward per level: the kernel adds the rebirth bonus to each
	// and writes the wallet once.
	const rewards: Reward[] = pays.map(({ cents }) => ({
		cents,
		kind: "credits",
	}));
	const items: { name: string; qty: number; quality: string }[] = [];
	for (const { qty, rarity } of chests) {
		const legacyId = CHEST_ITEM_IDS[rarity];
		const chest = store.get(legacyId);
		if (chest) {
			rewards.push({
				earned: levelsOf(pays, rarity),
				itemRef: String(legacyId),
				kind: "item",
				qty,
			});
			items.push({ name: chest.name, qty, quality: chest.quality ?? rarity });
		} else {
			ctx.audit({ levelUpChestMissing: legacyId });
		}
	}
	const box = store.get(BIRTHDAY_MYSTERY_BOX_ID);
	if (box) {
		rewards.push({
			earned: { kind: "birthday" },
			found: { method: "birthday" },
			itemRef: String(BIRTHDAY_MYSTERY_BOX_ID),
			kind: "item",
			qty: pays.length,
		});
		items.push({
			name: box.name,
			qty: pays.length,
			quality: box.quality ?? "Epic",
		});
	}
	const summary = await ctx.rewards.grant(input.userId, rewards, {
		reason: "levelUp",
	});
	const rolled = pays.reduce((sum, pay) => sum + pay.cents, 0);
	const paid = summary.wallet.credits ?? rolled;
	// Without the welcome boost of a new player, which `paid` includes (#1716).
	const perkCents = pays.reduce(
		(sum, pay) =>
			sum + rebirthCreditBonus(pay.cents, input.rebirths, "levelUp"),
		0
	);
	const perkChest = pays.some(
		({ chest, level }) => chest !== chestRarity(level)
	);
	const best = chests[0]?.rarity ?? "Common";
	if (perkCents > 0 || perkChest) {
		ctx.audit({
			rebirthPerks: {
				cents: rolled,
				chest: best,
				paid,
				rebirths: input.rebirths,
			},
		});
	}
	if (pays.length > 1) {
		// What each level of the jump paid, for support and for checking.
		ctx.audit({ levelUpPays: pays });
	}
	// `chest` is the best one: a plugin from before #1701 shows only that.
	ctx.notice(input.steamId, "economy.levelReward", {
		cents: paid,
		chest: best,
		chests,
		from: input.from,
		items,
		level: input.to,
		levels: pays.length,
		perkCents,
		perkChest,
	});
}

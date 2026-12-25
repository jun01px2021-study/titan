// Enchanting (#298): credits for a chance that one copy goes up a rarity. The
// copy stays the same one, with its serial, history, level, paint and hold; when
// it fails only the credits are gone. Steps and chances are in
// @hype/contracts/item-upgrades: they end at Mythic, so no crafted or staff
// rarity can be reached. Every try is in the ledger with its chance and roll.
import type {
	EnchantResult,
	EnchantView,
} from "@hype/contracts/item-upgrade-schema";
import {
	type EnchantStep,
	enchantCost,
	enchantStep,
} from "@hype/contracts/item-upgrades";
import type { mongoose } from "@hype/db";
import { randomInt } from "@hype/db/lib/fair";
import { withTransaction } from "@hype/db/lib/tx";
import { debit } from "@hype/db/lib/wallet";

import { effectivePrice, toItemDefView } from "./catalog";
import { itemNotFound } from "./errors";
import { enchantCopy } from "./item-gateway-upgrade";
import { type Id, loadOwned, type Owner, type StoreItemDoc } from "./items";
import {
	copyBlock,
	notUpgradeable,
	upgradeBlocked,
	upgradeChanged,
} from "./upgrade-copy";
import { copyBasis, isUpgradeable } from "./upgrade-rules";
import { findOrCreateVariant, findVariant, loadBase } from "./variants";

type Session = mongoose.ClientSession;

interface Plan {
	base: StoreItemDoc;
	/** What the shop's buy-back counts for the copy, in credits (cents). */
	basis: number;
	cost: number;
	step: EnchantStep;
	/** The item it becomes; null when no copy went that high yet. */
	target: StoreItemDoc | null;
}

/** What one try on a copy of `item` costs and gives; null when it has none. */
export async function enchantPlan(
	item: StoreItemDoc,
	paidPrice: number | null | undefined,
	session?: Session
): Promise<Plan | null> {
	const step = enchantStep(item.quality ?? "Common");
	const base =
		step && isUpgradeable(item) ? await loadBase(item, session) : null;
	// The base knows more than a variant: a title of the site has its key there.
	if (!(step && base && isUpgradeable({ ...base, quality: item.quality }))) {
		return null;
	}
	const target =
		(base.quality ?? "Common") === step.to
			? base
			: await findVariant(base._id, step.to, session);
	if (target?.retiredAt) {
		return null;
	}
	const basis = copyBasis(item, paidPrice);
	const next = effectivePrice(target?.price ?? 0, target?.sale ?? 0);
	return {
		base,
		basis,
		cost: enchantCost(step, { next, now: basis }),
		step,
		target,
	};
}

/** The Enchant part of an item's window; null for an item it is not for. */
export async function enchantView({
	item,
	row,
}: Awaited<ReturnType<typeof loadOwned>>): Promise<EnchantView | null> {
	const plan = await enchantPlan(item, row.paidPrice);
	return plan
		? {
				chance: plan.step.chance,
				closed: await copyBlock(row, "enchanted"),
				cost: plan.cost,
				from: item.quality ?? "Common",
				to: plan.step.to,
			}
		: null;
}

/**
 * One try on a copy. `cost` is the price the player agreed to: another one by
 * now refuses it (UPGRADE_CHANGED). The roll is made here, once per call.
 */
export async function enchantItem(
	owner: Owner,
	inventoryId: Id,
	cost: number
): Promise<EnchantResult> {
	const roll = randomInt(0, 10_000) / 100;
	return await withTransaction(async (session) => {
		const { item, row } = await loadOwned(owner, inventoryId, session);
		const plan = await enchantPlan(item, row.paidPrice, session);
		if (!plan) {
			throw notUpgradeable("This item cannot be enchanted.");
		}
		const blocked = await copyBlock(row, "enchanted", { session });
		if (blocked) {
			throw upgradeBlocked(blocked);
		}
		if (plan.cost !== cost) {
			throw upgradeChanged(
				"The price changed. You paid nothing; check it and try again."
			);
		}
		const { chance, to } = plan.step;
		const worked = roll < chance;
		const balance = await debit(owner.userId, "credits", cost, {
			meta: {
				chance,
				itemId: String(item._id),
				roll,
				to,
				worked,
			},
			reason: "inventory.enchant",
			ref: { id: row._id, type: "InventoryItem" },
			session,
		});
		if (!worked) {
			return {
				balance,
				item: toItemDefView(item),
				message: `It did not work. Your item is still ${item.quality ?? "Common"}.`,
				worked,
			};
		}
		const target =
			plan.target ??
			(await findOrCreateVariant(plan.base, to, session, { enchanted: true }))
				.variant;
		const paidPrice = row.noResale ? 0 : plan.basis + cost;
		const changed = await enchantCopy(
			row,
			owner.userId,
			{ itemId: target._id, paidPrice },
			session
		);
		if (!changed) {
			throw itemNotFound();
		}
		return {
			balance,
			item: toItemDefView(target),
			message: `It worked. Your item is ${to} now.`,
			worked,
		};
	});
}

// The website cart as an in-game menu (#1953): `store.cart.set`,
// `store.cart.clear`, `store.cart.checkout` and what
// `GET /players/:steamId64/cart` shows. Prices, limits, vouchers and sale
// rules are the website's (commerce/cart.ts).
//
// The checkout runs inside the event transaction with the GameEvent id as
// idempotency key: a repeated event returns its stored result and never
// charges twice, also when the player left or the map changed in between.
import type { VoucherProblem } from "@hype/contracts/vouchers";
import { ProfileModel } from "@hype/db";
import { getBalances } from "@hype/db/lib/wallet";
import type {
	GameCart,
	StoreCartCheckoutPayload,
	StoreCartCheckoutResult,
	StoreCartClearResult,
	StoreCartSetPayload,
	StoreCartSetResult,
} from "@hype/game-contract";

import {
	clearCart,
	getCart,
	getCartCount,
	payCartInGame,
	setCartQuantity,
} from "../../commerce/cart";
import { cleanItemName } from "../../commerce/items";
import type { EventCtx } from "../core/registry";
import type { ObjectId } from "../core/types";
import { itemRefOf, ownerOf } from "./items";

/** Bought items the plugin announces by name. */
const NAMED_ITEMS = 10;

/** Why the cart's voucher takes nothing off, in one short menu line. */
const VOUCHER_PROBLEM: Record<VoucherProblem, string> = {
	ended: "It has ended",
	expired: "It has expired",
	"no-copy": "You no longer have it",
	"no-match": "Not for these items",
	used: "You already used it",
	"used-up": "It is used up",
};

/** Money as the plugin reads it: whole cents as text, never negative. */
const cents = (value: number) => String(Math.max(0, Math.round(value)));

export async function applyCartSet(
	ctx: EventCtx,
	{ itemRef, quantity }: StoreCartSetPayload
): Promise<StoreCartSetResult> {
	const { userId } = ownerOf(ctx);
	const { name } = await setCartQuantity(userId, itemRef, quantity);
	return {
		cartCount: await getCartCount(userId),
		name,
		quantity,
	};
}

export async function applyCartClear(
	ctx: EventCtx
): Promise<StoreCartClearResult> {
	const { userId } = ownerOf(ctx);
	return { removed: await clearCart(userId) };
}

export async function applyCartCheckout(
	ctx: EventCtx,
	{ expectedTotalCents }: StoreCartCheckoutPayload
): Promise<StoreCartCheckoutResult> {
	const { steamId, userId } = ownerOf(ctx);
	const { items, total } = await payCartInGame(userId, {
		afterCommit: ctx.afterCommit,
		expectedTotal: Number(expectedTotalCents),
		requestId: `game:${ctx.eventId}`,
		session: ctx.session,
	});
	// Over the server's budget: the throw rolls the purchase back.
	ctx.budget("storeSpentCents", total);
	const balance = (await getBalances(userId, ctx.session))?.credits ?? 0;
	ctx.hot(steamId, "wallet.credits", balance);
	ctx.touch(steamId, "inventory");
	ctx.audit({ totalCents: total });

	const bought = new Map<string, StoreCartCheckoutResult["items"][number]>();
	for (const { id, name, quality } of items) {
		const seen = bought.get(id);
		if (seen) {
			seen.n += 1;
		} else {
			bought.set(id, { n: 1, name: cleanItemName(name), quality });
		}
	}
	return {
		balanceCents: cents(balance),
		count: items.length,
		items: [...bought.values()].slice(0, NAMED_ITEMS),
		totalCents: cents(total),
	};
}

/** The player's cart, total and balance; null for an unknown player. */
export async function cartForGame(steamId: string): Promise<GameCart | null> {
	const owner = await ProfileModel.findOne({ steamId }, "userId").lean<{
		userId: ObjectId;
	}>();
	if (!owner) {
		return null;
	}
	const [cart, balances] = await Promise.all([
		getCart(owner.userId),
		getBalances(owner.userId),
	]);
	const balance = balances?.credits ?? 0;
	const { voucher } = cart;
	const shown = (item: (typeof cart.lines)[number]["item"], n: number) => ({
		n,
		name: cleanItemName(item.name),
		quality: item.quality,
		ref: itemRefOf({ _id: item.id, legacyId: item.legacyId }),
	});
	return {
		balanceCents: cents(balance),
		count: cart.count,
		ended: (cart.ended ?? []).map((row) => shown(row.item, row.quantity)),
		leftCents: cents(balance - cart.total),
		lines: cart.lines.map((line) => ({
			...shown(line.item, line.quantity),
			totalCents: cents(line.lineTotal),
			unitCents: cents(line.unitPrice),
		})),
		missingCents: cents(cart.total - balance),
		totalCents: cents(cart.total),
		voucher: voucher
			? {
					discountCents: cents(voucher.discount),
					name: voucher.name,
					problem: voucher.problem ? VOUCHER_PROBLEM[voucher.problem] : "",
				}
			: null,
	};
}

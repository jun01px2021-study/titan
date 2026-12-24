// The player's own coloured gems (#184): what they hold, what they earned
// today, and 3 of one colour into 1 of another. Changing colours is the only
// thing coloured gems turn into; there is no way to gems, credits or Lucky
// Coins. What they buy is in ./spend.ts.
import {
	COLOURED_GEM_CHANGE_RATE,
	COLOURED_GEM_CURRENCIES,
	COLOURED_GEMS,
	type ColouredGemCurrency,
	colouredGemDay,
	colouredGemReset,
	GEM_COLOURS,
	type GemColour,
} from "@hype/contracts/coloured-gem-rules";
import type {
	ColouredGemChange,
	ColouredGemChangeInput,
	ColouredGemSummary,
} from "@hype/contracts/coloured-gems";
import { DomainError } from "@hype/contracts/errors";
import { ColouredGemDayModel, mongoose, ProfileModel } from "@hype/db";
import {
	applyColouredGems,
	InsufficientFunds,
	type WalletOptions,
} from "@hype/db/lib/wallet";

import { ownedSoldFlair } from "../flair/ownership";

export interface GemHolder {
	id: string;
	steamId: string;
}

const LOOKS = GEM_COLOURS.flatMap((colour) =>
	COLOURED_GEMS[colour].items.map(({ id }) => id)
);

/** GET /api/commerce/coloured-gems */
export async function colouredGemSummary(
	{ id, steamId }: GemHolder,
	now: Date = new Date()
): Promise<ColouredGemSummary> {
	const userId = new mongoose.Types.ObjectId(id);
	const [profile, days, owned] = await Promise.all([
		ProfileModel.findOne(
			{ userId },
			Object.fromEntries(COLOURED_GEM_CURRENCIES.map((c) => [c, 1]))
		).lean<Partial<Record<ColouredGemCurrency, number>>>(),
		ColouredGemDayModel.find(
			{ day: colouredGemDay(now), userId },
			{ colour: 1, earned: 1 }
		).lean(),
		ownedSoldFlair({ steamId, userId }, LOOKS),
	]);
	return {
		colours: GEM_COLOURS.map((colour) => ({
			balance: profile?.[COLOURED_GEMS[colour].currency] ?? 0,
			colour,
			earnedToday: days.find((day) => day.colour === colour)?.earned ?? 0,
		})),
		owned: LOOKS.filter((look) => owned.has(look)),
		resetsAt: colouredGemReset(now).toISOString(),
	};
}

/** Take gems of `colour`, and give gems of another; 409 when short. */
export async function payWithColour(
	userId: mongoose.Types.ObjectId,
	colour: GemColour,
	deltas: Partial<Record<ColouredGemCurrency, number>>,
	options: WalletOptions
): Promise<Record<ColouredGemCurrency, number>> {
	try {
		return await applyColouredGems(userId, deltas, options);
	} catch (cause) {
		if (cause instanceof InsufficientFunds) {
			// biome-ignore lint/style/useErrorCause: `cause` is the 5th constructor argument
			throw new DomainError(
				409,
				"INSUFFICIENT_COLOURED_GEMS",
				`You do not have enough ${colour} gems.`,
				undefined,
				{ cause }
			);
		}
		throw cause;
	}
}

/**
 * POST /api/commerce/coloured-gems/change: 3 gems of `from` for each of the
 * `amount` gems of `to`. It is not earning, so the daily limits do not count it.
 */
export async function changeColour(
	{ id }: GemHolder,
	{ amount, from, to }: ColouredGemChangeInput
): Promise<ColouredGemChange> {
	const spent = amount * COLOURED_GEM_CHANGE_RATE;
	const paid = COLOURED_GEMS[from].currency;
	const got = COLOURED_GEMS[to].currency;
	const balances = await payWithColour(
		new mongoose.Types.ObjectId(id),
		from,
		{ [got]: amount, [paid]: -spent },
		{ meta: { amount, from, to }, reason: "coloured-gems.change" }
	);
	return {
		fromBalance: balances[paid],
		got: amount,
		spent,
		toBalance: balances[got],
	};
}

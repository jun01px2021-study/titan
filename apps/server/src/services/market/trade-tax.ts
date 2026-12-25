// The tax on player trades (#147). Admins set the percent on
// /admin/commerce/trade-tax; it is off until they do. An offer keeps the
// percent it was sent with, and an accept only goes through while that is
// still the setting and the number the player saw: otherwise nothing moves and
// the player gets the new numbers. Whoever receives credits or gems pays, in
// the swap of ./trade-execute.ts. Items are never taxed.
import type {
	TradeTaxInput,
	TradeTaxSettings,
} from "@hype/contracts/trade-tax";
import {
	afterTradeTax,
	TRADE_TAX_DEFAULT,
	type TradeAmounts,
} from "@hype/contracts/trade-tax-limits";
import { TRADE_TAX_SETTINGS_KEY, TradeTaxSettingsModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import { formatCredits } from "@hype/db/lib/wallet";

import { logStaffAction, type StaffActor } from "../admin/logs";

import type { Session } from "./common";
import type { OfferLean } from "./trade-views";

/* -------------------------------- setting --------------------------------- */

interface TaxRow {
	percent: number;
	updatedAt?: Date | null;
}

async function readRow(session?: Session): Promise<TaxRow | null> {
	return await TradeTaxSettingsModel.findOne({ key: TRADE_TAX_SETTINGS_KEY })
		.session(session ?? null)
		.lean<TaxRow>();
}

const percentOf = (row: TaxRow | null) => row?.percent ?? TRADE_TAX_DEFAULT;

/** The percent of an offer that is sent now. */
export const tradeTaxPercent = async (session?: Session): Promise<number> =>
	percentOf(await readRow(session));

/** GET /api/admin/trade-tax */
export async function getTradeTaxSettings(): Promise<TradeTaxSettings> {
	const row = await readRow();
	return {
		percent: percentOf(row),
		updatedAt: row?.updatedAt?.toISOString() ?? null,
	};
}

/** PUT /api/admin/trade-tax (admin and up, logged with the reason). */
export async function saveTradeTaxSettings(
	actor: StaffActor,
	{ percent, reason }: TradeTaxInput
): Promise<TradeTaxSettings> {
	await withTransaction(async (session) => {
		const before = percentOf(await readRow(session));
		await TradeTaxSettingsModel.updateOne(
			{ key: TRADE_TAX_SETTINGS_KEY },
			{ $set: { percent, updatedBy: actor.id } },
			{ session, upsert: true }
		);
		await logStaffAction(
			actor,
			`changed the trade tax (${before}% -> ${percent}%): ${reason}`,
			{ session }
		);
	});
	return await getTradeTaxSettings();
}

/* --------------------------------- offers --------------------------------- */

const hasCurrency = ({ credits, gems }: TradeAmounts) =>
	credits > 0 || gems > 0;

/** What the sender and the partner give, in credits and gems. */
export const offerAmounts = (
	offer: Pick<OfferLean, "gems" | "money" | "partnerGems" | "partnerMoney">
): { partner: TradeAmounts; sender: TradeAmounts } => ({
	partner: { credits: offer.partnerMoney ?? 0, gems: offer.partnerGems ?? 0 },
	sender: { credits: offer.money ?? 0, gems: offer.gems ?? 0 },
});

/**
 * What each side gives as the mails to `viewer` show it: what they receive is
 * after the tax.
 */
export function amountsFor(
	offer: Parameters<typeof offerAmounts>[0] & Pick<OfferLean, "taxPercent">,
	viewer: "partner" | "sender"
) {
	const { partner, sender } = offerAmounts(offer);
	const percent = offer.taxPercent ?? 0;
	return viewer === "sender"
		? { partner: afterTradeTax(partner, percent), sender }
		: { partner, sender: afterTradeTax(sender, percent) };
}

/** The percent of an offer; 0 when it moves items only. */
export function offerTaxPercent(offer: OfferLean): number {
	const { partner, sender } = offerAmounts(offer);
	return hasCurrency(partner) || hasCurrency(sender)
		? (offer.taxPercent ?? 0)
		: 0;
}

/** The accept saw another percent than the setting: nothing may move. */
export class TradeTaxChanged extends Error {
	readonly offer: OfferLean;
	readonly percent: number;

	constructor(offer: OfferLean, percent: number) {
		super("The trade tax changed.");
		this.offer = offer;
		this.percent = percent;
	}
}

export const isTradeTaxChanged = (error: unknown): error is TradeTaxChanged =>
	error instanceof TradeTaxChanged;

/**
 * Refuses an accept unless the setting, the percent on the offer and the
 * percent the player saw are one number.
 */
export async function assertTradeTax(
	offer: OfferLean,
	seen: number,
	session: Session
): Promise<void> {
	const { partner, sender } = offerAmounts(offer);
	if (!(hasCurrency(partner) || hasCurrency(sender))) {
		return;
	}
	const percent = await tradeTaxPercent(session);
	if (percent !== (offer.taxPercent ?? 0) || percent !== seen) {
		throw new TradeTaxChanged(offer, percent);
	}
}

/** The sender asks for credits or gems and would get less than they agreed to. */
export const senderLoses = ({ offer, percent }: TradeTaxChanged): boolean =>
	hasCurrency(offerAmounts(offer).partner) && percent > (offer.taxPercent ?? 0);

const amountWords = ({ credits, gems }: TradeAmounts): string =>
	[
		...(credits > 0 ? [`$${formatCredits(credits)} credits`] : []),
		...(gems > 0 ? [`${gems} ${gems === 1 ? "gem" : "gems"}`] : []),
	].join(" and ");

/** The new numbers for the player who pressed Accept. */
export function taxChangedMessage(change: TradeTaxChanged): string {
	const { offer, percent } = change;
	const { partner, sender } = offerAmounts(offer);
	const now =
		percent === 0
			? "There is no trade tax now"
			: `The trade tax is ${percent}% now`;
	const nets = [
		...(hasCurrency(sender)
			? [`you get ${amountWords(afterTradeTax(sender, percent))}`]
			: []),
		...(hasCurrency(partner)
			? [`the sender gets ${amountWords(afterTradeTax(partner, percent))}`]
			: []),
	].join(" and ");
	return senderLoses(change)
		? `${now}: ${nets}. That is less than the sender agreed to, so this offer has ended. Ask for a new one.`
		: `${now}: ${nets}. Nothing has moved. Accept again if you agree.`;
}

/** Told to the sender when {@link senderLoses} ends their offer. */
export const taxEndedMessage = (percent: number): string =>
	`This trade offer has ended because the trade tax is ${percent}% now and you would get less than you asked for. You can send a new one.`;

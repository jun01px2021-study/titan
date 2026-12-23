// The trade behind a report (#1695): who may report a trade or a rating, and
// the trade's own record in the ticket, so staff read what really moved and
// not only what the reporter wrote.
import { plainText } from "@hype/contracts/colour-codes";
import type { OfferSide, TradeOffer } from "@hype/contracts/market";
import type { ContentReportType } from "@hype/contracts/support";
import { TradeRatingModel } from "@hype/db";
import { formatCredits } from "@hype/db/lib/wallet";

import { loadUserSummaries } from "../../market/common";
import { getOffer } from "../../market/trade-views";
import { SITE_URL } from "../constants";
import type { Actor } from "../tickets";

type Doc = Record<string, unknown>;

/** A trade can hold 200 items a side: enough to know it, not a wall of text. */
const MAX_ITEMS = 40;

/** Characters Markdown reads, out of names and comments players typed. */
const MARKDOWN = /[\\`*_[\]()<>#|~!]/g;
const SPACE = /\s+/g;
const typed = (text: string) =>
	text.replaceAll(SPACE, " ").replaceAll(MARKDOWN, "\\$&");

/**
 * A trade is reported by a player who was in it, a rating by the player it is
 * about; for anyone else they do not exist.
 */
export function mayReportTrade(
	actor: Actor,
	type: ContentReportType,
	doc: Doc
): boolean {
	const me = String(actor.userId);
	return type === "trade_rating"
		? String(doc.ratedId) === me
		: [doc.senderId, doc.partnerId].some((id) => String(id) === me);
}

const playerLine = (user: { name: string; steamId: string }) =>
	`[${typed(user.name)}](${SITE_URL}/u/${user.steamId}) (${user.steamId})`;

function given({ credits, gems, items }: OfferSide): string[] {
	const shown = items
		.slice(0, MAX_ITEMS)
		.map(({ item, serial }) =>
			[
				typed(
					item ? `${item.quality} ${plainText(item.name)}` : "Unknown item"
				),
				serial ? ` No. ${serial}` : "",
			].join("")
		);
	const lines = [
		...(credits > 0 ? [`${formatCredits(credits)} credits`] : []),
		...(gems > 0 ? [`${gems} gems`] : []),
		...shown,
		...(items.length > shown.length
			? [`and ${items.length - shown.length} more items`]
			: []),
	];
	return lines.length > 0 ? lines : ["nothing"];
}

const sideOf = (side: OfferSide) =>
	`${playerLine(side.user)} gave:\n${given(side)
		.map((line) => `- ${line}`)
		.join("\n")}`;

function offerRecord(offer: TradeOffer): string {
	return [
		`**Trade record** (offer #${offer.ref}, ${offer.gift ? "gift, " : ""}${offer.status})`,
		`Sent ${offer.createdAt}${offer.endedAt ? `, ended ${offer.endedAt}` : ""}`,
		sideOf(offer.sender),
		sideOf(offer.partner),
		offer.message ? `Message: ${typed(offer.message)}` : "No message.",
	].join("\n\n");
}

/** The ratings of a trade, or one rating, with who gave them. */
async function ratingLines(filter: Doc): Promise<string> {
	const rows = await TradeRatingModel.find(filter).sort({ _id: 1 }).lean();
	const raters = await loadUserSummaries(rows.map((row) => row.raterId));
	return rows
		.map((row) => {
			const rater = raters.get(String(row.raterId));
			return [
				`Rating by ${rater ? playerLine(rater) : "an unknown player"}: ${row.value}`,
				row.comment ? `, ${typed(row.comment)}` : "",
				row.removedAt ? " (removed)" : "",
			].join("");
		})
		.join("\n\n");
}

/** What staff read above the reporter's own words. */
export async function tradeRecord(
	actor: Actor,
	type: ContentReportType,
	doc: Doc
): Promise<string> {
	const rating = type === "trade_rating";
	const tradeId = String(rating ? doc.tradeId : doc._id);
	const [offer, ratings] = await Promise.all([
		getOffer(actor.userId, tradeId),
		ratingLines(rating ? { _id: doc._id } : { tradeId }),
	]);
	return [offerRecord(offer), ratings].filter(Boolean).join("\n\n");
}

// How many of the bot's trade offers for orders may be under way at the same
// time (TRADEBOT_ORDER_OFFERS_MAX_OPEN). An offer keeps its place until the
// order is paid or the offer is gone. At the limit the bot takes no other
// order, and new orders use the code, which never needs a place.
import { KeyPaymentOrderModel } from "@hype/db";

import type { TradebotConfig } from "./config";

/** The bot is sending it, or it waits on Steam. */
export const OPEN_STATES = ["sending", "sent"] as const;

const UNPAID = ["accepted", "held"] as const;

const open = { "botOffer.state": { $in: [...OPEN_STATES] } };
/** The player accepted the bot's offer and the order is not paid yet. */
const unpaid = {
	$expr: { $in: ["$tradeOfferId", { $ifNull: ["$botOffer.offerIds", []] }] },
	status: { $in: [...UNPAID] },
};

/** Without a real number it is one at a time, never "no limit". */
const maxOpen = ({ orderOffers }: TradebotConfig): number =>
	Number.isFinite(orderOffers?.maxOpen) ? Number(orderOffers?.maxOpen) : 1;

const placesTaken = (): Promise<number> =>
	KeyPaymentOrderModel.countDocuments({ $or: [open, unpaid] });

/** No further offer may leave now. */
export const openOffersFull = async (
	config: TradebotConfig
): Promise<boolean> => (await placesTaken()) >= maxOpen(config);

/** Asked after an order took its place: two calls in one moment can both find the last one free. */
export const tooManyOffers = async (config: TradebotConfig): Promise<boolean> =>
	(await placesTaken()) > maxOpen(config);

/** One more order may ask for an offer: the places taken and the orders that wait for one, other than `orderId`. */
export async function offerRoom(
	config: TradebotConfig,
	now: Date,
	orderId?: string
): Promise<boolean> {
	const taken = await KeyPaymentOrderModel.countDocuments({
		...(orderId ? { _id: { $ne: orderId } } : {}),
		$or: [
			open,
			unpaid,
			{
				"botOffer.state": "wanted",
				expiresAt: { $gt: now },
				status: "pending",
				way: { $ne: "self" },
			},
		],
	});
	return taken < maxOpen(config);
}

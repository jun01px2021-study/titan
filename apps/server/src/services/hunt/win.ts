// Somebody wins a hunt (#387): the prize, the gems, the title and the
// notification, in the transaction that ends the hunt.
import {
	HUNT_CARD_COUNT,
	HUNT_GEMS,
	HUNT_PATH,
	HUNT_TITLE_KEY,
	HUNT_TITLE_TEXT,
} from "@hype/contracts/hunt";
import {
	HuntCardModel,
	HuntModel,
	type mongoose,
	ProfileModel,
} from "@hype/db";
import { credit } from "@hype/db/lib/wallet";

import { notify } from "../core/notifications";
import { grantItems } from "../inventory/items";
import { ensureGrant } from "../titles/grants";
import { HUNT_REF, type HuntDoc, type Id } from "./hunts";

type Session = mongoose.ClientSession;

export interface HuntWinner {
	/** How many cards they held. */
	cards: number;
	steamId: string;
	userId: Id;
}

const howText = (cards: number): string =>
	cards >= HUNT_CARD_COUNT
		? "You were the first with all nine cards."
		: `You had the most cards when the hunt ended: ${cards} of ${HUNT_CARD_COUNT}.`;

async function pay(
	hunt: HuntDoc,
	prizeItemId: Id,
	{ cards, steamId, userId }: HuntWinner,
	session: Session
): Promise<void> {
	const ref = { id: hunt._id, type: HUNT_REF };
	await grantItems({ steamId, userId }, prizeItemId, 1, session, {
		cause: { activity: "hunt", origin: "reward", ref },
	});
	await credit(userId, "gems", HUNT_GEMS, {
		reason: "hunt.win",
		ref,
		session,
	});
	const title = await ensureGrant({
		key: HUNT_TITLE_KEY,
		session,
		source: "hunt",
		userId,
	});
	if (title.status === "missing") {
		throw new Error("the title of The Hunt has no store item");
	}
	await notify(
		{
			category: "items",
			href: HUNT_PATH,
			message: `${howText(cards)} Your prize, ${HUNT_GEMS.toLocaleString("en-US")} gems and the title ${HUNT_TITLE_TEXT} are yours.`,
			recipientId: userId,
			title: `You won ${hunt.name}`,
			type: "hunt.won",
		},
		session
	);
}

/** No card is out any more once a hunt has ended. */
export const clearPlacements = async (
	huntId: Id,
	session: Session
): Promise<void> => {
	await HuntCardModel.updateMany(
		{ huntId },
		{ $set: { placement: null } },
		{ session }
	);
};

/**
 * End the running hunt with this winner and pay them. Null when it had ended
 * already, else the winner's name; the ending is one conditional write, so of
 * two winners at once one is paid.
 */
export async function winHunt(
	hunt: HuntDoc,
	winner: HuntWinner,
	now: Date,
	session: Session
): Promise<string | null> {
	const { prizeItemId } = hunt;
	if (!prizeItemId) {
		throw new Error(`hunt ${hunt.number} runs without a prize`);
	}
	const profile = await ProfileModel.findOne(
		{ userId: winner.userId },
		{ name: 1 },
		{ session }
	).lean<{ name?: string }>();
	const name = profile?.name || "A player";
	const won = await HuntModel.updateOne(
		{ _id: hunt._id, state: "running" },
		{
			$set: {
				endedAt: now,
				nextAt: null,
				state: "won",
				winner: { ...winner, name },
			},
		},
		{ session }
	);
	if (won.modifiedCount === 0) {
		return null;
	}
	await clearPlacements(hunt._id, session);
	await pay(hunt, prizeItemId, winner, session);
	return name;
}

// "I have all nine cards" (#387): the win. One transaction checks the cards,
// ends the hunt and pays the prize, the gems and the title. Ending it is a
// conditional write, so of two players at once one wins, and a second press by
// the winner is told so and pays nothing.
import {
	HUNT_CARDS_MISSING,
	HUNT_GEMS,
	HUNT_OVER,
	HUNT_PATH,
	HUNT_TITLE_KEY,
	HUNT_TITLE_TEXT,
	type HuntClaimResult,
} from "@hype/contracts/hunt";
import {
	HuntCardModel,
	HuntModel,
	type mongoose,
	ProfileModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import { credit } from "@hype/db/lib/wallet";

import { HttpError, notFound } from "../../lib/errors";
import { notify } from "../core/notifications";
import { grantItems, type Owner } from "../inventory/items";
import { ensureGrant } from "../titles/grants";
import {
	cardsOf,
	HUNT_REF,
	type HuntDoc,
	heldCards,
	type Id,
	itemsById,
} from "./hunts";
import { isFullHand } from "./view";

type Session = mongoose.ClientSession;

const over = (message: string) => new HttpError(409, HUNT_OVER, message);

/** The prize, the gems, the title and the notification of the winner. */
async function payWinner(
	hunt: HuntDoc,
	prizeItemId: Id,
	owner: { steamId: string; userId: Id },
	session: Session
): Promise<void> {
	const ref = { id: hunt._id, type: HUNT_REF };
	await grantItems(owner, prizeItemId, 1, session, {
		cause: { activity: "hunt", origin: "reward", ref },
	});
	await credit(owner.userId, "gems", HUNT_GEMS, {
		reason: "hunt.win",
		ref,
		session,
	});
	const title = await ensureGrant({
		key: HUNT_TITLE_KEY,
		session,
		source: "hunt",
		userId: owner.userId,
	});
	if (title.status === "missing") {
		throw new Error("the title of The Hunt has no store item");
	}
	await notify(
		{
			category: "items",
			href: HUNT_PATH,
			message: `You were the first with all nine cards. Your prize, ${HUNT_GEMS.toLocaleString("en-US")} gems and the title ${HUNT_TITLE_TEXT} are yours.`,
			recipientId: owner.userId,
			title: `You won ${hunt.name}`,
			type: "hunt.won",
		},
		session
	);
}

/** `POST /api/hunt/claim`. */
export async function claimHunt(
	owner: Owner,
	number: number,
	now: Date = new Date()
): Promise<HuntClaimResult> {
	const userId = owner.userId as Id;
	const { hunt, repeated } = await withTransaction(async (session) => {
		const doc = await HuntModel.findOne({ number }, null, {
			session,
		}).lean<HuntDoc>();
		if (!doc || doc.state === "draft") {
			throw notFound("There is no such hunt.");
		}
		if (doc.state === "won" && String(doc.winner?.userId) === String(userId)) {
			return { hunt: doc, repeated: true };
		}
		if (doc.state === "won") {
			throw over("Another player already won this hunt.");
		}
		if (doc.state !== "running") {
			throw over("This hunt has ended.");
		}
		const held = await heldCards(
			await cardsOf(doc._id, session),
			userId,
			session
		);
		if (!isFullHand(held)) {
			throw new HttpError(
				409,
				HUNT_CARDS_MISSING,
				"You need all nine cards of this hunt in your inventory, not wrapped as a present.",
				{ held }
			);
		}
		const { prizeItemId } = doc;
		if (!prizeItemId) {
			throw new Error(`hunt ${number} runs without a prize`);
		}
		const profile = await ProfileModel.findOne(
			{ userId },
			{ name: 1 },
			{ session }
		).lean<{ name?: string }>();
		const won = await HuntModel.updateOne(
			{ _id: doc._id, state: "running" },
			{
				$set: {
					endedAt: now,
					nextAt: null,
					state: "won",
					winner: {
						name: profile?.name || "A player",
						steamId: owner.steamId,
						userId,
					},
				},
			},
			{ session }
		);
		if (won.modifiedCount === 0) {
			throw over("Another player already won this hunt.");
		}
		await HuntCardModel.updateMany(
			{ huntId: doc._id },
			{ $set: { placement: null } },
			{ session }
		);
		await payWinner(
			doc,
			prizeItemId,
			{ steamId: owner.steamId, userId },
			session
		);
		return { hunt: doc, repeated: false };
	});
	const prizes = await itemsById([hunt.prizeItemId]);
	return {
		gems: HUNT_GEMS,
		hunt: hunt.number,
		prize: prizes.get(String(hunt.prizeItemId)) ?? null,
		repeated,
		title: HUNT_TITLE_TEXT,
	};
}

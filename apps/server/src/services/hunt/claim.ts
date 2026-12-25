// "I have all nine cards" (#387): the win. One transaction checks the cards,
// ends the hunt and pays the winner (./win.ts). Ending it is a
// conditional write, so of two players at once one wins, and a second press by
// the winner is told so and pays nothing.
import {
	HUNT_CARDS_MISSING,
	HUNT_GEMS,
	HUNT_OVER,
	HUNT_TITLE_TEXT,
	type HuntClaimResult,
} from "@hype/contracts/hunt";
import { HuntModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { HttpError, notFound } from "../../lib/errors";
import type { Owner } from "../inventory/items";
import { cardsOf, type HuntDoc, heldCards, type Id, itemsById } from "./hunts";
import { isFullHand } from "./view";
import { winHunt } from "./win";

const over = (message: string) => new HttpError(409, HUNT_OVER, message);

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
		const winner = { cards: held.length, steamId: owner.steamId, userId };
		if (!(await winHunt(doc, winner, now, session))) {
			throw over("Another player already won this hunt.");
		}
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

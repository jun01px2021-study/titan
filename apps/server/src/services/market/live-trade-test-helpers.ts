// Shared by the live trade tests (#535): two players at a table, and the way
// to the final review.
import { REVIEW_COUNTDOWN_MS } from "@hype/contracts/live-trade-rules";
import type { LiveTradeActionBody } from "@hype/contracts/live-trades";
import { LiveTradeModel, ProfileModel } from "@hype/db";

import type { Actor } from "./common";
import { makeUser } from "./exchange-test-helpers";
import { inviteToTrade } from "./live-trade-invite";
import type { TableRow } from "./live-trade-store";
import { actAtTable } from "./live-trades";

/** A player whose page is open and who takes offers from everybody. */
export async function onlineUser(
	name: string,
	credits = 0,
	gems = 0
): Promise<Actor> {
	const actor = await makeUser(name, credits);
	await ProfileModel.updateOne(
		{ userId: actor.userId },
		{
			$set: {
				gems,
				lastSeenWebAt: new Date(),
				"settings.tradeOffersTitan": "everyone",
			},
		}
	);
	return actor;
}

export const tableOf = async (id: string): Promise<TableRow> => {
	const row = await LiveTradeModel.findById(id).lean<TableRow>();
	if (!row) {
		throw new Error("no such table");
	}
	return row;
};

export const invite = (red: Actor, blu: Actor) =>
	inviteToTrade(red, String(blu.userId));

/** RED invited, BLU sat down. */
export async function openTable(red: Actor, blu: Actor): Promise<string> {
	const id = await invite(red, blu);
	await actAtTable(blu, id, { type: "accept" });
	return id;
}

/** Presses one after the other, each with the table's version of that moment. */
export async function press(
	actor: Actor,
	id: string,
	...actions: (LiveTradeActionBody | "confirm" | "ready")[]
): Promise<void> {
	for (const action of actions) {
		// biome-ignore lint/performance/noAwaitInLoops: one press after the other, like a player
		const { version } = (await tableOf(id)).state;
		await actAtTable(
			actor,
			id,
			typeof action === "string" ? { type: action, version } : action
		);
	}
}

/** The final review as if its countdown is over. */
export async function skipCountdown(id: string): Promise<void> {
	const { state } = await tableOf(id);
	await LiveTradeModel.updateOne(
		{ _id: id },
		{
			$set: {
				"state.reviewAt": (state.reviewAt ?? 0) - REVIEW_COUNTDOWN_MS,
			},
		}
	);
}

/** Both pressed Ready and Confirm is open. */
export async function toReview(red: Actor, blu: Actor, id: string) {
	await press(red, id, "ready");
	await press(blu, id, "ready");
	await skipCountdown(id);
}

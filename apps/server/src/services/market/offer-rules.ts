// Who may send a player trade offers (#1738): their choice for Titan and for
// Steam (Settings > Privacy > Trading) and what it lets a viewer do. The
// server asks here before it opens an offer or hands out a trade link.
import type { mongoose } from "@hype/db";

import { eitherBlocked } from "../social/block-checks";
import { friendsSince } from "../social/follows";

import { type Id, toObjectId } from "./common";

type ObjectId = mongoose.Types.ObjectId;

const CHOICES = ["everyone", "friends", "unlisted", "private"] as const;
type OfferChoice = (typeof CHOICES)[number];
export type OfferRelation = "blocked" | "friend" | "stranger";

/** The stored choice. Nobody's link opens by itself: unset is Unlisted. */
export const offerChoice = (value: unknown): OfferChoice =>
	CHOICES.find((choice) => choice === value) ?? "unlisted";

/** What two different players are to each other; a block counts both ways. */
export async function offerRelation(
	viewerId: Id,
	userId: ObjectId
): Promise<OfferRelation> {
	if (await eitherBlocked(viewerId, userId)) {
		return "blocked";
	}
	const since = await friendsSince(toObjectId(viewerId), userId);
	return since ? "friend" : "stranger";
}

/** The choice shows "Send trade offer" to this viewer, without any link. */
export const isOfferedTo = (
	choice: OfferChoice,
	relation: OfferRelation
): boolean =>
	(choice === "everyone" && relation !== "blocked") ||
	(choice === "friends" && relation === "friend");

/**
 * Whether the viewer may open a Titan offer. `withLink`: they came with the
 * player's current trade URL, which is enough for Everyone and Unlisted, is
 * asked for by Unlisted only, and never enough for Friends only and Private.
 */
export async function titanOfferAccess(
	value: unknown,
	withLink: boolean,
	viewerId: Id,
	userId: ObjectId
): Promise<"closed" | "mismatch" | "ok"> {
	const choice = offerChoice(value);
	if (choice === "private") {
		return "closed";
	}
	if (choice === "unlisted") {
		return withLink ? "ok" : "mismatch";
	}
	if (choice === "everyone" && withLink) {
		return "ok";
	}
	const relation = await offerRelation(viewerId, userId);
	return isOfferedTo(choice, relation) ? "ok" : "closed";
}

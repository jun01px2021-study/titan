// "Interested" (#1922): who would play a server, a playlist or a mission if
// enough others would. One row per player and target. It ends after
// `INTERESTED_MS`, when the player joins or leaves a server (./ends.ts), or
// when they switch it off.
import {
	INTERESTED_MAX,
	INTERESTED_MS,
	INTERESTED_PEOPLE_MAX,
	type InterestedState,
	type InterestedTarget,
	interestedKey,
} from "@hype/contracts/interested";
import { type mongoose, ProfileModel, ServerInterestModel } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";

import { HttpError } from "../../../lib/http";
import { loadUserCards } from "../../core/user-cards";
import { canViewProfile } from "../../social/profiles";
import { tellWhenEnough } from "./fill";
import { findPlace, isPlaying } from "./places";

export interface InterestedPlayer {
	steamId: string;
	userId: mongoose.Types.ObjectId;
}

/** Who may be named to everybody: public profiles, in the order given. */
async function publicOnly(
	ids: readonly mongoose.Types.ObjectId[]
): Promise<string[]> {
	const profiles = await ProfileModel.find({ userId: { $in: ids } })
		.select("settings userId")
		.lean();
	const open = new Set(
		profiles
			.filter((profile) => canViewProfile(profile, null))
			.map((profile) => String(profile.userId))
	);
	return ids.map(String).filter((id) => open.has(id));
}

/** Who is interested now. `userId` is the player who asks, null signed out. */
export async function readInterest(
	target: InterestedTarget,
	userId: string | null,
	now = new Date()
): Promise<InterestedState> {
	const key = interestedKey(target);
	const [place, rows] = await Promise.all([
		findPlace(target, now),
		ServerInterestModel.find({ expiresAt: { $gt: now }, target: key })
			.select("expiresAt userId")
			.sort({ createdAt: 1 })
			.lean(),
	]);
	const named = await publicOnly(rows.map((row) => row.userId));
	const shown = named.slice(0, INTERESTED_PEOPLE_MAX);
	const cards = await loadUserCards(shown);
	const mine = rows.find((row) => String(row.userId) === userId);
	return {
		available: place !== null,
		count: rows.length,
		hidden: rows.length - named.length,
		mine: mine !== undefined,
		people: shown.flatMap((id) => {
			const card = cards.get(id);
			return card
				? {
						avatar: card.avatar,
						flair: card.flair,
						name: card.name,
						steamId: card.steamId,
					}
				: [];
		}),
		target: key,
		title: place?.title ?? "",
		until: mine ? mine.expiresAt.toISOString() : null,
	};
}

/** Pressing twice, or on two open pages, leaves one row and one end. */
async function saveInterest(
	target: string,
	{ steamId, userId }: InterestedPlayer,
	now: Date
): Promise<void> {
	try {
		await ServerInterestModel.updateOne(
			{ target, userId },
			{
				$setOnInsert: {
					createdAt: now,
					expiresAt: new Date(now.getTime() + INTERESTED_MS),
					steamId,
					toldAt: null,
				},
			},
			{ upsert: true }
		);
	} catch (error) {
		if (!isDuplicateKeyError(error)) {
			throw error;
		}
	}
}

/** The player is interested; with enough of them everybody gets the notice. */
export async function addInterest(
	target: InterestedTarget,
	player: InterestedPlayer,
	now = new Date()
): Promise<InterestedState> {
	const key = interestedKey(target);
	const place = await findPlace(target, now);
	if (!place) {
		throw new HttpError(
			409,
			"INTERESTED_UNAVAILABLE",
			"None of our servers can run this right now."
		);
	}
	if (isPlaying(place, player.steamId)) {
		throw new HttpError(
			409,
			"INTERESTED_PLAYING",
			"You are playing this already."
		);
	}
	const { userId } = player;
	// The database clears ended rows about once a minute.
	await ServerInterestModel.deleteMany({ expiresAt: { $lte: now }, userId });
	const others = await ServerInterestModel.countDocuments({
		target: { $ne: key },
		userId,
	});
	if (others >= INTERESTED_MAX) {
		throw new HttpError(
			409,
			"INTERESTED_TOO_MANY",
			`You can be interested in ${INTERESTED_MAX} things at once. End one first.`
		);
	}
	// Saved before the count: two who press at the same moment see each other.
	await saveInterest(key, player, now);
	await tellWhenEnough(key, place, now);
	return readInterest(target, String(userId), now);
}

/** The player switches it off. */
export async function dropInterest(
	target: InterestedTarget,
	{ userId }: InterestedPlayer
): Promise<InterestedState> {
	await ServerInterestModel.deleteOne({
		target: interestedKey(target),
		userId,
	});
	return readInterest(target, String(userId));
}

// The gifts waiting for a player in game (#1934), for `!gifts`: one list of
// every kind (./gift-sources.ts), and opening one through the website's
// services. The route has already checked that the player is on the calling
// server.
import { DomainError } from "@hype/contracts/errors";
import { ProfileModel } from "@hype/db";
import {
	GAME_GIFTS_MAX,
	type GameGift,
	type GameGiftOpenBody,
	type GameGiftOpenResult,
} from "@hype/game-contract";

import { getActiveBan } from "../../core/bans";
import { GIFT_SOURCES, type GiftOwner, type OpenedGift } from "./gift-sources";
import { stripGameMarkup } from "./util";

/** Longest name, label, note and list of contents, in characters. */
const NAME_MAX = 64;
const LABEL_MAX = 120;
const NOTE_MAX = 500;
const CONTENTS_MAX = 600;

async function ownerOf(steamId: string): Promise<GiftOwner | null> {
	const profile = await ProfileModel.findOne({ steamId })
		.select({ name: 1, userId: 1 })
		.lean();
	return profile?.userId
		? {
				name: profile.name || steamId,
				steamId,
				userId: String(profile.userId),
			}
		: null;
}

/** Every gift that waits: the Secret Santa parcel first, trade gifts last. */
export async function listGameGifts(
	steamId: string,
	now = new Date()
): Promise<GameGift[]> {
	const owner = await ownerOf(steamId);
	if (!owner) {
		return [];
	}
	const { birthday, offer, santa, wrap } = GIFT_SOURCES;
	const lists = await Promise.all(
		[santa, birthday, wrap, offer].map((source) => source.list(owner, now))
	);
	return lists
		.flat()
		.slice(0, GAME_GIFTS_MAX)
		.map((gift) => ({
			...gift,
			from: stripGameMarkup(gift.from, NAME_MAX),
			label: stripGameMarkup(gift.label, LABEL_MAX),
		}));
}

const notOpened = (
	status: GameGiftOpenResult["status"],
	message: string
): GameGiftOpenResult => ({
	contents: "",
	from: "",
	message,
	note: "",
	status,
});

const GONE = "This gift is not waiting for you any more.";

function openedResult(gift: OpenedGift): GameGiftOpenResult {
	const from = stripGameMarkup(gift.from, NAME_MAX);
	return {
		contents: stripGameMarkup(gift.contents, CONTENTS_MAX),
		from,
		message: gift.already
			? "This gift is open already. What was in it is yours."
			: `You opened a gift${from ? ` from ${from}` : ""}!`,
		note: stripGameMarkup(gift.note, NOTE_MAX),
		status: gift.already ? "already" : "opened",
	};
}

/**
 * Opens one gift for the player. Repeating it (a second press, a request
 * sent again) answers `already` and gives nothing.
 */
export async function openGameGift(
	steamId: string,
	{ id, kind }: GameGiftOpenBody,
	now = new Date()
): Promise<GameGiftOpenResult> {
	const owner = await ownerOf(steamId);
	if (!owner) {
		return notOpened("not_linked", "Sign in on titan.tf first to open gifts.");
	}
	// The website has no session for a banned player.
	if (await getActiveBan(steamId, now)) {
		return notOpened("banned", "Banned accounts cannot open gifts.");
	}
	try {
		const opened = await GIFT_SOURCES[kind].open(owner, id, now);
		return opened ? openedResult(opened) : notOpened("gone", GONE);
	} catch (error) {
		if (!(error instanceof DomainError) || error.status >= 500) {
			throw error;
		}
		return error.status === 404
			? notOpened("gone", GONE)
			: notOpened("refused", stripGameMarkup(error.message));
	}
}

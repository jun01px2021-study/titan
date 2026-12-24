// Staff confirm the winner of an art contest (#404) and its art is put to
// use, each type in a place the site already has:
//
//   banner       the card at the top of the home page (the "home" site alert)
//   avatarFrame  an avatar frame like the Item Designer's, for sale in the
//                shop, with one copy for the winner
//
// Who wins is not a choice: it is the entry the votes put first.
import {
	CONTEST_ERROR_CODES as CODES,
	contestPhase,
} from "@hype/contracts/art-contests";
import { DomainError } from "@hype/contracts/errors";
import { idOfPiece } from "@hype/contracts/flair-piece";
import { PIECE_START } from "@hype/contracts/flair-piece-options";
import {
	SITE_ITEM_TYPE,
	siteFlairImage,
	siteItemFunction,
} from "@hype/contracts/site-items";
import { WORKSHOP_DEFAULT_PRICE } from "@hype/contracts/workshop-destinations";
import {
	ArtContestEntryModel,
	ArtContestModel,
	type mongoose,
	ProfileModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { updateAlert } from "../admin/alerts";
import { logStaffAction } from "../admin/logs";
import { notify } from "../core/notifications";
import { ownStillPicture } from "../flair/own-picture";
import { checkedPiece } from "../flair/pieces/check";
import { grantItems } from "../inventory/items";
import {
	type ItemActor,
	invalidateItemCaches,
} from "../inventory/staff-items/audit";
import { createStaffItem } from "../inventory/staff-items/mutations";
import { escapeMarkdown } from "../updates/bbcode/markdown";
import { authorOf, loadAuthors } from "../workshop/common";
import {
	type ContestDoc,
	contestOf,
	contestPath,
	type EntryDoc,
	entryNotFound,
	rankEntries,
	standingEntries,
	votesByEntry,
} from "./common";

type Session = mongoose.ClientSession;

const refused = (code: string, message: string) =>
	new DomainError(409, code, message);

const alreadyConfirmed = () =>
	refused(CODES.confirmed, "The winner of this contest is confirmed already.");

/** The entry the votes put first, which has to be the one staff looked at. */
async function leaderToConfirm(
	contest: ContestDoc,
	entryId: string
): Promise<EntryDoc> {
	if (contestPhase(contest) !== "finished") {
		throw refused(CODES.notFinished, "Voting has not ended yet.");
	}
	if (contest.winnerEntryId) {
		throw alreadyConfirmed();
	}
	const [entries, votes] = await Promise.all([
		standingEntries(contest._id),
		votesByEntry(contest._id),
	]);
	const [leader] = rankEntries(entries, votes);
	if (!leader) {
		throw refused(CODES.noEntries, "This contest has no entry to confirm.");
	}
	if (String(leader._id) !== entryId) {
		throw refused(
			CODES.leaderChanged,
			"Another entry leads now. Look at the contest again."
		);
	}
	return leader;
}

/** Record the winner, tell the player and write the staff log. */
async function settle(
	actor: ItemActor,
	contest: ContestDoc,
	entry: EntryDoc,
	{ itemId, used }: { itemId: string | null; used: string },
	session: Session
): Promise<void> {
	const stands = await ArtContestEntryModel.exists({
		_id: entry._id,
		removedAt: null,
	}).session(session);
	if (!stands) {
		throw entryNotFound();
	}
	const claimed = await ArtContestModel.updateOne(
		{ _id: contest._id, winnerEntryId: null },
		{
			$set: {
				confirmedAt: new Date(),
				confirmedById: actor.id,
				itemId,
				winnerEntryId: entry._id,
			},
		},
		{ session }
	);
	if (claimed.modifiedCount !== 1) {
		throw alreadyConfirmed();
	}
	await notify(
		{
			category: "system",
			href: contestPath(contest._id),
			message: `Your entry "${entry.title}" won "${contest.title}". ${used}`,
			payload: {},
			recipientId: entry.userId,
			title: "You won the art contest",
			type: "contest.won",
		},
		session
	);
	await logStaffAction(
		actor,
		`confirmed "${entry.title}" of user ${String(entry.userId)} as the winner of the art contest "${contest.title}"${itemId ? ` (item ${itemId})` : " (home page banner)"}`,
		{ session }
	);
}

async function makeBanner(
	actor: ItemActor,
	contest: ContestDoc,
	entry: EntryDoc,
	url: string
): Promise<void> {
	const authors = await loadAuthors([entry.userId]);
	const { name } = authorOf(authors, entry.userId);
	// Saved first: a retry after a failed record below saves the same card.
	await updateAlert(
		"home",
		{
			background: url,
			color: "primary",
			icon: "",
			message: `**${escapeMarkdown(entry.title)}** by ${escapeMarkdown(name)} won the community vote.\n\n[See the contest](${contestPath(contest._id)})`,
			title: contest.title,
			videoLink: "",
			videoType: "none",
		},
		actor.id
	);
	await withTransaction((session) =>
		settle(
			actor,
			contest,
			entry,
			{ itemId: null, used: "It is now the banner on the home page." },
			session
		)
	);
}

async function makeFrame(
	actor: ItemActor,
	contest: ContestDoc,
	entry: EntryDoc
): Promise<void> {
	const piece = await checkedPiece(entry.userId, {
		...PIECE_START.frame,
		glow: 0,
		picture: { size: 120, upload: entry.uploadId },
	});
	const look = idOfPiece(piece, true);
	const profile = await ProfileModel.findOne({ userId: entry.userId })
		.select({ steamId: 1 })
		.lean<{ steamId: string }>();
	await withTransaction(async (session) => {
		const { item } = await createStaffItem(
			// The price is the fixed one of Workshop items, not a choice.
			{ ...actor, isRoot: true },
			{
				description: `The winning avatar frame of the art contest "${contest.title}".`,
				function: siteItemFunction({ id: look, source: "flair" }),
				image: siteFlairImage(look),
				name: entry.title,
				price: WORKSHOP_DEFAULT_PRICE,
				reason: "Winner of an art contest",
				type: SITE_ITEM_TYPE,
			},
			{ session }
		);
		if (profile) {
			await grantItems(
				{ steamId: profile.steamId, userId: entry.userId },
				item.id,
				1,
				session,
				{
					cause: {
						activity: "contest",
						feed: false,
						origin: "reward",
						ref: { id: contest._id, type: "ArtContest" },
					},
				}
			);
		}
		await settle(
			actor,
			contest,
			entry,
			{
				itemId: item.id,
				used: profile
					? "It is now an avatar frame in the shop, and yours is in your backpack."
					: "It is now an avatar frame in the shop.",
			},
			session
		);
	});
	invalidateItemCaches();
}

/** POST /admin/:id/confirm. */
export async function confirmWinner(
	actor: ItemActor,
	contestId: string,
	entryId: string
): Promise<void> {
	const contest = await contestOf(contestId);
	const entry = await leaderToConfirm(contest, entryId);
	if (String(entry.userId) === actor.id) {
		throw new DomainError(
			403,
			CODES.ownEntry,
			"This entry is yours, so other staff confirm it."
		);
	}
	const picture = await ownStillPicture(entry.userId, entry.uploadId);
	if (!picture) {
		throw refused(
			CODES.entryPicture,
			"The picture of this entry is gone. Remove the entry first."
		);
	}
	await (contest.type === "banner"
		? makeBanner(actor, contest, entry, picture.url)
		: makeFrame(actor, contest, entry));
}

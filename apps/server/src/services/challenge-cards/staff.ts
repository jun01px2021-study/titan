// Staff side of challenge cards (#111): every open card, newest first, and
// remove one. A card gives nothing, so nothing has to be taken back.
import type {
	CardAdminItem,
	CardAdminList,
	CardAdminQuery,
	CardRemoved,
} from "@hype/contracts/challenge-cards";
import { playerContractLawLabel } from "@hype/contracts/player-contracts";
import { ChallengeCardModel, ChallengeCardRunModel } from "@hype/db";
import { cursorFilter, cursorPage } from "@hype/db/lib/pagination";
import { withTransaction } from "@hype/db/lib/tx";

import { logStaffAction, type StaffActor } from "../admin/logs";
import { loadProfileCards } from "../core/user-cards";
import type { CardRow } from "./cards";
import { cardError } from "./errors";

const ADMIN_PAGE = 30;

/** GET /api/challenge-cards/admin */
export async function adminCards(
	query: CardAdminQuery
): Promise<CardAdminList> {
	const rows = await ChallengeCardModel.find({
		$and: [{ status: query.tab }, cursorFilter(query.cursor, "createdAt", -1)],
	})
		.sort({ createdAt: -1, _id: -1 })
		.limit(ADMIN_PAGE + 1)
		.lean<CardRow[]>();
	const page = cursorPage(rows, ADMIN_PAGE, (row) => ({
		id: row._id,
		v: row.createdAt,
	}));
	const players = await loadProfileCards(
		page.items.map((card) => card.authorSteamId),
		{ by: "steamId" }
	);
	return {
		items: page.items.map((card): CardAdminItem => {
			const player = players.get(card.authorSteamId);
			return {
				author: {
					avatar: player?.avatar ?? "",
					name: player?.name || card.authorName || "Player",
					steamId: card.authorSteamId,
				},
				completions: card.completions,
				createdAt: card.createdAt.toISOString(),
				goal: card.goal,
				id: String(card._id),
				name: card.name,
				objective: playerContractLawLabel(card.code),
				plays: card.plays,
				rating: card.ratingCount > 0 ? card.ratingSum / card.ratingCount : 0,
				ratings: card.ratingCount,
				removedAt: card.removedAt?.toISOString() ?? null,
				removedReason: card.removedReason,
				status: card.status,
			};
		}),
		nextCursor: page.nextCursor,
	};
}

/** Remove a card for everyone. The runs on it stop once that is saved. */
export async function removeCard(
	actor: StaffActor,
	cardId: string,
	reason: string,
	now = new Date()
): Promise<CardRemoved> {
	await withTransaction(async (session) => {
		const card = await ChallengeCardModel.findOneAndUpdate(
			{ _id: cardId, status: { $ne: "removed" } },
			{
				$set: {
					removedAt: now,
					removedById: actor.id,
					removedReason: reason,
					status: "removed",
				},
			},
			{ returnDocument: "after", session }
		).lean<CardRow | null>();
		if (!card) {
			throw cardError("notFound");
		}
		await logStaffAction(
			actor,
			`removed the challenge card "${card.name}" (${cardId}) of ${card.authorSteamId}: ${reason}`,
			{ session }
		);
	});
	// Many players can be on it, each with counters coming in: not part of the
	// transaction. Until then playedCards() leaves the card out.
	await ChallengeCardRunModel.updateMany(
		{ cardId, status: "active" },
		{ $set: { status: "stopped" } }
	);
	return { id: cardId, status: "removed" };
}

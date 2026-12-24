// The contracts hub read (`GET /api/progression/hub`): every contract run
// and quest of the player plus the job board, with the server clock, the
// side contract count, the group contracts (./hub-groups.ts), the drop timer
// of quests and the next restock. A
// visitor gets the board and the locked Titan+ quests only. Actions:
// ./hub-actions.ts.

import type { ContractsHub } from "@hype/contracts/contracts-hub";
import { mongoose, ProfileModel } from "@hype/db";
import { isoOrNull } from "@hype/db/lib/created-at";
import { QUESTS } from "@hype/game-contract";

import { calculateLevel } from "../../core/level";
import { placesOf } from "../../game/challenges-contracts/config";
import { heldChallenges } from "./hub-challenges";
import { groupContracts } from "./hub-groups";
import { nextRestockAt } from "./hub-parts";
import { lockedPlusQuests } from "./hub-plus-quests";
import { heldQuests } from "./hub-quests";
import { boardContracts, heldContracts } from "./hub-runs";

interface ViewerProfile {
	credits?: number | null;
	name?: string | null;
	plusUntil?: Date | null;
	score?: number | null;
	steamId?: string | null;
}

export async function buildHub(
	userId: string | null,
	now = new Date()
): Promise<ContractsHub> {
	const id = userId ? new mongoose.Types.ObjectId(userId) : null;
	const profile = id
		? await ProfileModel.findOne(
				{ userId: id },
				{ credits: 1, name: 1, plusUntil: 1, score: 1, steamId: 1 }
			).lean<ViewerProfile>()
		: null;
	const viewer =
		id && profile
			? {
					level: calculateLevel(Math.max(0, profile.score ?? 0)),
					userId: id,
				}
			: null;
	const owner =
		id && profile?.steamId ? { steamId: profile.steamId, userId: id } : null;
	const [board, held, quests, plusQuests, packs, groups] = await Promise.all([
		boardContracts(viewer, now),
		id ? heldContracts(id, now) : Promise.resolve(null),
		owner
			? heldQuests(owner, { plusUntil: profile?.plusUntil }, now)
			: Promise.resolve(null),
		lockedPlusQuests(owner, profile?.plusUntil, now),
		id ? heldChallenges(id, now) : Promise.resolve([]),
		groupContracts(owner, now),
	]);
	return {
		contracts: [
			...(held?.cards ?? []),
			...(quests?.cards ?? []),
			...plusQuests,
			...packs,
			// One they hold is not on offer to them (#1858).
			...board.cards.filter((c) => !held?.contractIds.has(c.id)),
		],
		groups,
		jobs: { nextRestockAt: nextRestockAt(now).toISOString() },
		now: now.toISOString(),
		places: placesOf(board.config, profile?.plusUntil, now),
		quests: quests?.quests ?? { max: QUESTS.maxActive, nextDropAt: null },
		side: board.side,
		syncedAt: isoOrNull(held?.lastProgressAt ?? null),
		viewer:
			id && userId
				? {
						credits: Math.max(0, Math.floor(profile?.credits ?? 0)),
						name: profile?.name ?? "",
						userId,
					}
				: null,
	};
}

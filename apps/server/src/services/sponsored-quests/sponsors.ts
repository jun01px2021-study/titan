// Who may sponsor a quest, what they can sponsor as, and who never gets one:
// the sponsor and the people who run the sponsored server with them.
import {
	SPONSORED_QUEST_LIMITS as L,
	type QuestSponsor,
	type SponsoredQuestTarget,
	type SponsoredQuestTargetOption,
} from "@hype/contracts/sponsored-quests";
import {
	type mongoose,
	type SponsoredQuest,
	SponsoredServerModel,
} from "@hype/db";

import { getCreator } from "../game/players-chat/creator";
import { reasonsFor, type Standing } from "../player-contracts/gates";
import { authorDisplayName } from "../player-contracts/text";
import { staffPlace } from "../servers/format";
import { sponsoredServersOf } from "../servers/sponsored/access";
import { questNotEligible } from "./errors";

type Session = mongoose.ClientSession;

/** Why `s` may not sponsor a quest (empty: allowed). */
export const sponsorReasons = (s: Standing): string[] =>
	reasonsFor(s, L.sponsorMinLevel, L.sponsorMinAccountDays, "sponsor a quest");

export const NO_TARGET =
	"You need a live sponsored server, or a creator tag, to sponsor a quest.";

/** What a player can sponsor as now: their live servers, their creator page. */
export async function sponsorTargets(
	s: Pick<Standing, "name" | "steamId" | "userId">,
	now: Date
): Promise<SponsoredQuestTargetOption[]> {
	const [servers, creator] = await Promise.all([
		sponsoredServersOf(
			{ id: s.userId, steamId: s.steamId },
			undefined,
			now.getTime()
		),
		getCreator(s.steamId),
	]);
	return [
		...servers.map(({ server }) => ({
			href: `/servers/${String(server._id)}`,
			id: String(server._id),
			kind: "server" as const,
			name: staffPlace(server).name,
		})),
		...(creator.twitch || creator.youtube
			? [
					{
						href: `/u/${s.steamId}`,
						id: "",
						kind: "creator" as const,
						name: authorDisplayName(s.name),
					},
				]
			: []),
	];
}

/** The picked one of their targets, or 403. */
export function pickedTarget(
	targets: readonly SponsoredQuestTargetOption[],
	target: SponsoredQuestTarget
): SponsoredQuestTargetOption {
	const found = targets.find(
		(t) =>
			t.kind === target.kind &&
			(target.kind === "creator" || t.id === target.serverId)
	);
	if (!found) {
		throw questNotEligible([
			targets.length === 0
				? NO_TARGET
				: "This server is not a live sponsored server of yours.",
		]);
	}
	return found;
}

type SponsorFields = Pick<
	SponsoredQuest,
	"kind" | "rewardCents" | "serverId" | "serverName" | "steamId" | "userName"
>;

/** The sponsor as players see it. */
export const sponsorOf = (quest: SponsorFields): QuestSponsor => ({
	cents: quest.rewardCents,
	...(quest.kind === "server"
		? { href: `/servers/${String(quest.serverId)}`, name: quest.serverName }
		: { href: `/u/${quest.steamId}`, name: quest.userName }),
});

type RunFields = Pick<SponsoredQuest, "serverId" | "steamId" | "userId"> & {
	_id: mongoose.Types.ObjectId;
};

/**
 * The quests of which this player is the sponsor, or runs the sponsored server
 * with them. Read now, so somebody who became a co-admin after the proposal
 * counts too.
 */
export async function runBy(
	quests: readonly RunFields[],
	player: {
		steamId?: string | null;
		userId: mongoose.Types.ObjectId | string;
	},
	session?: Session
): Promise<Set<string>> {
	const serverIds = quests.flatMap((q) => (q.serverId ? [q.serverId] : []));
	const run =
		serverIds.length > 0
			? await SponsoredServerModel.find(
					{
						$and: [
							{
								$or: [
									{ active: true },
									{ userId: { $in: quests.map((q) => q.userId) } },
								],
							},
							{
								$or: [
									{ userId: player.userId },
									...(player.steamId
										? [{ coAdminSteamIds: player.steamId }]
										: []),
								],
							},
						],
						gameServerId: { $in: serverIds },
					},
					{ gameServerId: 1 },
					{ session }
				).lean()
			: [];
	const servers = new Set(run.map((row) => String(row.gameServerId)));
	return new Set(
		quests
			.filter(
				(q) =>
					String(q.userId) === String(player.userId) ||
					q.steamId === player.steamId ||
					(q.serverId && servers.has(String(q.serverId)))
			)
			.map((q) => String(q._id))
	);
}

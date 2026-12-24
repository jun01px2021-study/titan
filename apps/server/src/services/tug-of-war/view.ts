// What the site shows of Black vs White (#380).
import type { TugEventView, TugState } from "@hype/contracts/tug-of-war";
import {
	TUG_ACTIVE_XP,
	type TugSide,
	tugPosition,
} from "@hype/contracts/tug-of-war-rules";
import {
	ChallengeModel,
	ChallengeSetModel,
	type TugEvent,
	TugEventModel,
	TugPlayerModel,
} from "@hype/db";
import type { Types } from "mongoose";

import { scoresOf } from "./score";

const DAY_MS = 86_400_000;
const PAST_EVENTS = 5;

type Reward = NonNullable<TugEventView["reward"]>;

/** Everyone who picked a side, by event and side. */
async function countPlayers(
	eventIds: Types.ObjectId[]
): Promise<Map<string, number>> {
	const groups = await TugPlayerModel.aggregate<{
		_id: { eventId: Types.ObjectId; side: TugSide };
		players: number;
	}>([
		{ $match: { eventId: { $in: eventIds } } },
		{
			$group: {
				_id: { eventId: "$eventId", side: "$side" },
				players: { $sum: 1 },
			},
		},
	]);
	return new Map(
		groups.map((g) => [`${g._id.eventId}:${g._id.side}`, g.players])
	);
}

/** The campaign contract of each event, by its id. */
async function loadRewards(
	events: TugEvent[]
): Promise<Map<string, Omit<Reward, "days">>> {
	const setIds = events.map((e) => e.rewardSetId);
	const [sets, contracts] = await Promise.all([
		ChallengeSetModel.find(
			{ _id: { $in: setIds } },
			{ enabled: 1, expiresAt: 1, name: 1 }
		).lean(),
		ChallengeModel.find({ setId: { $in: setIds } }, { name: 1, setId: 1 })
			.sort({ name: 1 })
			.lean(),
	]);
	return new Map(
		sets.map((set) => [
			String(set._id),
			{
				contracts: contracts
					.filter((c) => String(c.setId) === String(set._id))
					.map((c) => c.name),
				expiresAt:
					set.enabled && set.expiresAt ? set.expiresAt.toISOString() : null,
				name: set.name,
			},
		])
	);
}

function phaseOf(event: TugEvent, now: Date): TugEventView["phase"] {
	if (event.status !== "live") {
		return "ended";
	}
	return now < event.endsAt ? "live" : "counting";
}

export async function viewEvents(
	events: TugEvent[],
	now: Date
): Promise<TugEventView[]> {
	if (events.length === 0) {
		return [];
	}
	const [players, rewards] = await Promise.all([
		countPlayers(events.map((e) => e._id)),
		loadRewards(events),
	]);
	return events.map((event) => {
		const id = String(event._id);
		const scores = scoresOf(event);
		const reward = rewards.get(String(event.rewardSetId));
		const team = (side: TugSide) => ({
			active: event[side].active,
			players: players.get(`${id}:${side}`) ?? 0,
			score: scores[side],
			xp: event[side].xp,
		});
		return {
			countedTo: event.foldedTo.toISOString(),
			endedAt: event.endedAt?.toISOString() ?? null,
			endsAt: event.endsAt.toISOString(),
			id,
			name: event.name,
			phase: phaseOf(event, now),
			position: tugPosition(scores, event.pullXp),
			pullXp: event.pullXp,
			reward: reward ? { ...reward, days: event.rewardDays } : null,
			startsAt: event.startsAt.toISOString(),
			teams: { black: team("black"), white: team("white") },
			winner: (event.winner ?? null) as TugEventView["winner"],
		};
	});
}

/** The event on now, or the last one while its winners play their contract. */
const isCurrent = (event: TugEvent, now: Date): boolean =>
	event.status === "live" ||
	(event.endedAt !== null &&
		event.endedAt !== undefined &&
		now.getTime() < event.endedAt.getTime() + event.rewardDays * DAY_MS);

export async function getTugState(
	userId: string | null,
	now: Date = new Date()
): Promise<TugState> {
	const [live, ended] = await Promise.all([
		TugEventModel.findOne({ status: "live" }).lean<TugEvent>(),
		TugEventModel.find({ status: "ended" })
			.sort({ startsAt: -1 })
			.limit(PAST_EVENTS + 1)
			.lean<TugEvent[]>(),
	]);
	const newest = live ?? ended[0];
	const current = newest && isCurrent(newest, now) ? newest : null;
	const past = ended.filter((e) => e !== current).slice(0, PAST_EVENTS);
	const views = await viewEvents(current ? [current, ...past] : past, now);
	const player =
		current && userId
			? await TugPlayerModel.findOne(
					{ eventId: current._id, userId },
					{ rewardedAt: 1, side: 1, xp: 1 }
				).lean()
			: null;
	return {
		event: current ? (views[0] ?? null) : null,
		past: current ? views.slice(1) : views,
		viewer:
			current && userId
				? {
						active: (player?.xp ?? 0) >= TUG_ACTIVE_XP,
						rewarded: Boolean(player?.rewardedAt),
						side: (player?.side as TugSide | undefined) ?? null,
						xp: player?.xp ?? 0,
					}
				: null,
	};
}

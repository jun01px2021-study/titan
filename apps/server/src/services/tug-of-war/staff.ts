// Staff side of Black vs White (#380): start one, end it early, call it off.
// Nothing starts by itself.
import { randomBytes } from "node:crypto";
import { DomainError } from "@hype/contracts/errors";
import type {
	TugAdmin,
	TugAdminEvent,
	TugStart,
} from "@hype/contracts/tug-of-war";
import { TUG_LIMITS } from "@hype/contracts/tug-of-war-rules";
import {
	ChallengeCategoryModel,
	ChallengeModel,
	ChallengeSetModel,
	type TugEvent,
	TugEventModel,
	TugPlayerModel,
	UserChallengeModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import { logStaffAction, type StaffActor } from "../admin/logs";
import { queueInGameBroadcast } from "../casino/common";
import { cancelLine, startLine } from "./chat";
import { winnersOf } from "./settle";
import { viewEvents } from "./view";

const MINUTE_MS = 60_000;
const EVENTS_SHOWN = 20;
const PACKS_LOOKED_AT = 100;

/**
 * Packs nobody can start on their own: switched off, or behind an event code.
 * Packs of a season, an event, a sponsor or the gem shop have rules of their
 * own and are left out.
 */
const PACK_FILTER = {
	$or: [{ enabled: false }, { code: { $gt: "" } }],
	eventId: null,
	gemPrice: { $in: [0, null] },
	parkedAt: null,
	rewardsFrom: null,
	seasonKey: { $in: ["", null] },
};

async function rewardPacks(): Promise<TugAdmin["packs"]> {
	const categories = await ChallengeCategoryModel.find(
		{ enabled: true },
		{ _id: 1 }
	).lean();
	const sets = await ChallengeSetModel.find(
		{ ...PACK_FILTER, categoryId: { $in: categories.map((c) => c._id) } },
		{ code: 1, name: 1 }
	)
		.sort({ _id: -1 })
		.limit(PACKS_LOOKED_AT)
		.lean();
	const ids = sets.map((s) => s._id);
	const [contracts, taken] = await Promise.all([
		ChallengeModel.find({ setId: { $in: ids } }, { setId: 1 }).lean(),
		UserChallengeModel.distinct("setId", { setId: { $in: ids } }),
	]);
	const used = new Set(taken.map(String));
	return sets
		.map((set) => ({
			contracts: contracts.filter((c) => String(c.setId) === String(set._id))
				.length,
			hasCode: set.code !== "",
			id: String(set._id),
			name: set.name,
		}))
		.filter((pack) => pack.contracts > 0 && !used.has(pack.id));
}

const REWARD_PROBLEM =
	"The campaign contract is empty. Add a contract to it on the Campaigns page, and the winners get it within a minute.";

async function adminEvents(now: Date): Promise<TugAdminEvent[]> {
	const events = await TugEventModel.find()
		.sort({ startsAt: -1 })
		.limit(EVENTS_SHOWN)
		.lean<TugEvent[]>();
	const views = await viewEvents(events, now);
	return await Promise.all(
		events.map(async (event, i) => {
			const view = views[i];
			if (!view) {
				throw new Error("every event has a view");
			}
			const isWon = event.status === "ended" && event.winner !== null;
			const [winners, rewarded] = isWon
				? await Promise.all([
						TugPlayerModel.countDocuments(winnersOf(event)),
						TugPlayerModel.countDocuments({
							...winnersOf(event),
							rewardedAt: { $ne: null },
						}),
					])
				: [0, 0];
			const isStuck =
				isWon && !event.rewardsPaidAt && !view.reward?.contracts.length;
			return {
				...view,
				rewarded,
				rewardProblem: isStuck ? REWARD_PROBLEM : null,
				status: event.status as TugAdminEvent["status"],
				winners,
			};
		})
	);
}

export async function tugAdmin(now: Date = new Date()): Promise<TugAdmin> {
	const [events, packs] = await Promise.all([adminEvents(now), rewardPacks()]);
	return { events, packs };
}

function checkEnd(endsAt: Date, now: Date): void {
	const minutes = (endsAt.getTime() - now.getTime()) / MINUTE_MS;
	if (minutes < TUG_LIMITS.eventMinutes) {
		throw new DomainError(
			400,
			"INVALID_INPUT",
			`The event has to run for at least ${TUG_LIMITS.eventMinutes} minutes.`
		);
	}
	if (minutes > TUG_LIMITS.eventDays * 24 * 60) {
		throw new DomainError(
			400,
			"INVALID_INPUT",
			`The event can run for at most ${TUG_LIMITS.eventDays} days.`
		);
	}
}

/** Starts an event now. The reward pack stays shut until a side has won. */
export async function startTug(
	staff: StaffActor,
	input: TugStart,
	now: Date = new Date()
): Promise<TugAdmin> {
	checkEnd(input.endsAt, now);
	try {
		await withTransaction(async (session) => {
			const [event] = await TugEventModel.create(
				[
					{
						chatAt: now,
						endsAt: input.endsAt,
						foldedTo: now,
						name: input.name,
						pullXp: input.pullXp,
						rewardDays: input.rewardDays,
						rewardSetId: input.rewardSetId,
						startedBy: staff.id,
						startsAt: now,
					},
				],
				{ session }
			);
			// A code nobody knows keeps the pack an event pack: it never starts by
			// itself, and only winners get it.
			const pack = await ChallengeSetModel.findOneAndUpdate(
				{ ...PACK_FILTER, _id: input.rewardSetId },
				{
					$set: {
						code: `BVW-${randomBytes(12).toString("hex").toUpperCase()}`,
						enabled: false,
					},
				},
				{ returnDocument: "after", session }
			).lean();
			const [contracts, taken] = pack
				? [
						await ChallengeModel.countDocuments(
							{ setId: pack._id },
							{ session }
						),
						await UserChallengeModel.exists({ setId: pack._id }).session(
							session
						),
					]
				: [0, null];
			if (!pack || contracts === 0 || taken) {
				throw new DomainError(
					409,
					"TUG_PACK_UNFIT",
					"This campaign contract cannot be the reward. Pick one from the list."
				);
			}
			await logStaffAction(
				staff,
				`started Black vs White "${input.name}" (${String(event?._id)}) until ${input.endsAt.toISOString()}, ${input.pullXp} XP a player to win, reward "${pack.name}" for ${input.rewardDays} days`,
				{ session }
			);
			await queueInGameBroadcast({ chat: startLine(input.name) }, session);
		});
	} catch (error) {
		if (isDuplicateKeyError(error)) {
			// biome-ignore lint/style/useErrorCause: `cause` is the 5th constructor argument
			throw new DomainError(
				409,
				"TUG_LIVE",
				"An event is already running. End it first.",
				undefined,
				{ cause: error }
			);
		}
		throw error;
	}
	return await tugAdmin(now);
}

const over = () =>
	new DomainError(409, "TUG_OVER", "This event is already over.");

/**
 * Ends the event now. The XP earned until now still counts: the job adds it up
 * and the side in front wins, about a minute later.
 */
export async function endTug(
	staff: StaffActor,
	input: { eventId: string; reason: string },
	now: Date = new Date()
): Promise<TugAdmin> {
	await withTransaction(async (session) => {
		const event = await TugEventModel.findOneAndUpdate(
			{ _id: input.eventId, endsAt: { $gt: now }, status: "live" },
			{ $set: { endsAt: now } },
			{ returnDocument: "after", session }
		).lean<TugEvent>();
		if (!event) {
			throw over();
		}
		await logStaffAction(
			staff,
			`ended Black vs White "${event.name}" (${input.eventId}) early: ${input.reason}`,
			{ session }
		);
	});
	return await tugAdmin(now);
}

/** Calls the event off: no winner, and the reward pack stays shut. */
export async function cancelTug(
	staff: StaffActor,
	input: { eventId: string; reason: string },
	now: Date = new Date()
): Promise<TugAdmin> {
	await withTransaction(async (session) => {
		const event = await TugEventModel.findOneAndUpdate(
			{ _id: input.eventId, status: "live" },
			{ $set: { endedAt: now, status: "cancelled" } },
			{ returnDocument: "after", session }
		).lean<TugEvent>();
		if (!event) {
			throw over();
		}
		await logStaffAction(
			staff,
			`called off Black vs White "${event.name}" (${input.eventId}): ${input.reason}`,
			{ session }
		);
		await queueInGameBroadcast({ chat: cancelLine(event.name) }, session);
	});
	return await tugAdmin(now);
}

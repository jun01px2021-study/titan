// A newcomer says who helped them (#178, /helpers and the profile menu). Every
// different newcomer counts once for the helper's level (./counts.ts), so the
// guards against counting one person twice are here:
//   - yourself: refused;
//   - again: nothing changes, one row per pair of players;
//   - each other: whoever was thanked by a player cannot thank them back;
//   - shared accounts: a newcomer who signed in from the connection of the
//     helper, or of somebody who thanked them lately, is refused. The answer
//     never says which account it was;
//   - bought thanks: HELPER_RULES.maxThanks for each newcomer.
// Two requests at the same moment can pass that last number or the connection
// check by one; the row per pair is the only rule the database keeps.
import { DomainError } from "@hype/contracts/errors";
import { HELPER_RULES, type HelpersOverview } from "@hype/contracts/helpers";
import {
	countedRoleLevel,
	ROLE_LEVELS,
	roleLevelLabel,
	roleLevelOf,
} from "@hype/contracts/role-levels";
import { HelperThanksModel, mongoose, ProfileModel } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import { notify } from "../core/notifications";
import {
	toUserHits,
	USER_HIT_FIELDS,
	type UserSearchHit,
} from "../core/search";
import { sharesAddress } from "../core/shared-address";
import { standingOf } from "../player-contracts/gates";
import { assertNotBlocked } from "../social/block-checks";
import { handSetLevelOf } from "../titles/role-level-rows";
import { helperCountOf } from "./counts";
import { NEWCOMER_REASONS, newcomerState } from "./newcomer";

type ObjectId = mongoose.Types.ObjectId;

/** The newest players who thanked the helper whose connections are compared. */
const COMPARED_THANKERS = 50;

const oid = (id: ObjectId | string): ObjectId =>
	new mongoose.Types.ObjectId(String(id));

/** Both user ids, the lower one first. */
const pairOf = (a: ObjectId, b: ObjectId): string =>
	[String(a), String(b)].sort().join(":");

/** GET /api/core/helpers: your own level, whom you thanked and what is left. */
export async function helpersOverview(
	user: ObjectId | string,
	now = new Date()
): Promise<HelpersOverview<UserSearchHit>> {
	const userId = oid(user);
	const [count, byHand, newcomer, rows] = await Promise.all([
		helperCountOf(userId),
		handSetLevelOf("helper", userId),
		newcomerState(userId, now),
		HelperThanksModel.find({ newcomerId: userId })
			.sort({ createdAt: -1 })
			.limit(HELPER_RULES.maxThanks * 2)
			.lean<{ createdAt: Date; helperId: ObjectId }[]>(),
	]);
	const players = await toUserHits(
		await ProfileModel.find(
			{ userId: { $in: rows.map((row) => row.helperId) } },
			USER_HIT_FIELDS
		).lean()
	);
	const playerOf = new Map(players.map((p) => [p.userId, p]));
	return {
		mine: {
			count,
			level: roleLevelOf(countedRoleLevel("helper", count), byHand),
		},
		newcomer,
		rules: {
			maxThanks: HELPER_RULES.maxThanks,
			minPlaySeconds: HELPER_RULES.minPlaySeconds,
			newcomerDays: HELPER_RULES.newcomerDays,
		},
		thanks: rows.flatMap((row) => {
			const player = playerOf.get(String(row.helperId));
			return player ? [{ createdAt: row.createdAt.toISOString(), player }] : [];
		}),
	};
}

/**
 * Whether these two are done already: true when this newcomer thanked this
 * helper before. Throws when it was the other way round.
 */
async function alreadyThanked(
	newcomerId: ObjectId,
	helperId: ObjectId
): Promise<boolean> {
	const row = await HelperThanksModel.findOne(
		{ pair: pairOf(newcomerId, helperId) },
		{ newcomerId: 1 }
	).lean<{ newcomerId: ObjectId } | null>();
	if (row && String(row.newcomerId) !== String(newcomerId)) {
		throw new DomainError(
			409,
			"THANKED_YOU",
			"This player thanked you for your help, so you cannot thank them back."
		);
	}
	return row !== null;
}

async function assertNewcomer(newcomerId: ObjectId, now: Date): Promise<void> {
	const { reason } = await newcomerState(newcomerId, now);
	if (reason === NEWCOMER_REASONS.used) {
		throw new DomainError(409, "THANKS_LIMIT", reason);
	}
	if (reason !== null) {
		throw new DomainError(403, "NOT_A_NEWCOMER", reason);
	}
}

/** Refuses a second account of the helper, or of somebody who thanked them. */
async function assertOtherPeople(
	newcomerId: ObjectId,
	helperId: ObjectId,
	now: Date
): Promise<void> {
	const thankers = await HelperThanksModel.find({ helperId }, { newcomerId: 1 })
		.sort({ createdAt: -1 })
		.limit(COMPARED_THANKERS)
		.lean<{ newcomerId: ObjectId }[]>();
	const others = [helperId, ...thankers.map((row) => row.newcomerId)];
	if (await sharesAddress(newcomerId, others, now)) {
		throw new DomainError(
			403,
			"SHARED_CONNECTION",
			"This thanks cannot count: this player, or somebody who thanked them, was on the same internet connection as you."
		);
	}
}

/** What the helper reads: the thanks, and the level it brought or the next one. */
function noticeText(newcomer: string, count: number): string {
	const thanks = `${newcomer} says you helped them as a newcomer.`;
	const level = countedRoleLevel("helper", count);
	if (level > countedRoleLevel("helper", count - 1)) {
		return `${thanks} You are now ${roleLevelLabel("helper", level)}.`;
	}
	const next = ROLE_LEVELS.helper.steps[level];
	if (!next?.need) {
		return thanks;
	}
	const missing = next.need - count;
	return `${thanks} ${missing} more ${missing === 1 ? "newcomer" : "newcomers"} to ${next.name}.`;
}

/**
 * POST /api/core/helpers: `newcomer` says that the player with `steamId`
 * helped them. Safe to repeat: the second time nothing is written.
 */
export async function thankHelper(input: {
	newcomer: ObjectId | string;
	now?: Date;
	steamId: string;
}): Promise<void> {
	const { now = new Date(), steamId } = input;
	const newcomerId = oid(input.newcomer);
	const profile = await ProfileModel.findOne({ steamId }, { userId: 1 }).lean<{
		userId: ObjectId;
	} | null>();
	if (!profile) {
		throw new DomainError(
			404,
			"PLAYER_NOT_FOUND",
			"This player was not found on Titan."
		);
	}
	const helperId = profile.userId;
	if (String(helperId) === String(newcomerId)) {
		throw new DomainError(400, "SELF_THANKS", "You cannot thank yourself.");
	}
	if (await alreadyThanked(newcomerId, helperId)) {
		return;
	}
	await assertNewcomer(newcomerId, now);
	await assertNotBlocked(newcomerId, helperId);
	const [me, helper] = await Promise.all([
		standingOf(newcomerId, now),
		standingOf(helperId, now),
	]);
	if (!helper || helper.banned) {
		throw new DomainError(
			403,
			"HELPER_BANNED",
			"This player is banned and cannot be thanked."
		);
	}
	await assertOtherPeople(newcomerId, helperId, now);
	const count = (await helperCountOf(helperId)) + 1;
	try {
		await withTransaction(async (session) => {
			await HelperThanksModel.create(
				[
					{
						createdAt: now,
						helperId,
						newcomerId,
						pair: pairOf(newcomerId, helperId),
					},
				],
				{ session }
			);
			await notify(
				{
					category: "activity",
					href: "/helpers",
					message: noticeText(me?.name ?? "A player", count),
					recipientId: helperId,
					senderId: newcomerId,
					title: "Thanks for your help",
					type: "helper.thanked",
				},
				session
			);
		});
	} catch (error) {
		// The same two at the same moment: the other request wrote the row.
		if (!isDuplicateKeyError(error)) {
			throw error;
		}
		await alreadyThanked(newcomerId, helperId);
	}
}

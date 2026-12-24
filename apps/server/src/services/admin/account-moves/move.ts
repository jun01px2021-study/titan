// Moving a player to another Steam account (#246), root only: the preview, the
// move and "Try again". The parts: ./blockers.ts and ./rows.ts say whether it
// may happen, ./switch.ts makes it happen in one transaction, ./sweep.ts
// rewrites what is left in the background. Asking for a move that was already
// made answers with that move and does nothing, so a repeated request is safe.
import type {
	AccountMovePreview,
	AccountMoveResult,
} from "@hype/contracts/account-moves";
import { UserModel } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { SECTION_NAMES } from "@hype/game-contract";

import { HttpError } from "../../../lib/errors";
import { logEvent } from "../../../lib/request-log";
import { bumpRevs, revFromDate } from "../../game/core/revs";
import { resyncBans } from "../ban-lift";
import type { StaffActor } from "../logs";
import { moveBlockers } from "./blockers";
import { balancesOf, loadParties, type Parties, type Party } from "./parties";
import { findMove, type MoveRow, toMoveView } from "./record";
import { playerRows, targetRows } from "./rows";
import { endSignIns, otherSignIns } from "./sign-ins";
import { restartMove, wakeSweep } from "./sweep";
import { type MoveOutcome, switchAccounts } from "./switch";

const partyView = ({ steamId, user }: Party) => ({
	id: String(user._id),
	image: user.image ?? null,
	name: user.name,
	steamId,
});

const subjectOf = ({ steamId, user }: Party) => ({ steamId, userId: user._id });

async function checks(parties: Parties, now: Date) {
	const [blockers, target] = await Promise.all([
		moveBlockers(parties, now),
		targetRows(subjectOf(parties.to)),
	]);
	const ready = blockers.length === 0 && target.clashes.length === 0;
	return { ...target, blockers, ready };
}

/** What a move would do and what is in its way. Writes nothing. */
export async function previewMove(
	userId: string,
	toSteamId: string,
	now = new Date()
): Promise<AccountMovePreview> {
	const parties = await loadParties(userId, toSteamId);
	const [result, rows, balances, signIns] = await Promise.all([
		checks(parties, now),
		playerRows(subjectOf(parties.from)),
		balancesOf(parties.from.user._id),
		otherSignIns(parties.from.user._id),
	]);
	return {
		...result,
		...rows,
		balances,
		player: partyView(parties.from),
		signIns,
		target: partyView(parties.to),
	};
}

/** The move of this player to this Steam account when it is already theirs. */
async function moveAlreadyMade(
	userId: string,
	toSteamId: string
): Promise<MoveRow | null> {
	const move = await findMove(userId, toSteamId);
	if (!move) {
		return null;
	}
	const user = await UserModel.findById(userId, { steamId: 1 }).lean();
	return user?.steamId === toSteamId ? move : null;
}

const rowInTheWay = () =>
	new HttpError(
		409,
		"MOVE_CLASH",
		"The new Steam account already has a record this move would need. Nothing was moved"
	);

/**
 * After the commit: sign-ins that another request made during the move end,
 * the site lockout and the game servers read both SteamIDs again, and the
 * sweep starts. None of it can undo the move, so a failure here is only
 * logged: the job runs on its schedule anyway and ends the sign-ins as well.
 */
async function afterMove(move: MoveRow, now: Date): Promise<void> {
	const rev = revFromDate(now);
	const [signIns] = await Promise.allSettled([endSignIns(move)]);
	const results = await Promise.allSettled([
		resyncBans(move.fromSteamId, now),
		resyncBans(move.toSteamId, now),
		bumpRevs(move.fromSteamId, SECTION_NAMES, rev),
		bumpRevs(move.toSteamId, SECTION_NAMES, rev),
		wakeSweep(),
	]);
	for (const result of [signIns, ...results]) {
		if (result.status === "rejected") {
			logEvent(
				"warn",
				{ action: "admin.account_move.after_failed", move: String(move._id) },
				result.reason
			);
		}
	}
}

interface MoveInput {
	actor: StaffActor;
	reason: string;
	removeSignIns: boolean;
	toSteamId: string;
	userId: string;
}

async function checkAndSwitch(
	{ toSteamId, userId, ...input }: MoveInput,
	now: Date
): Promise<MoveOutcome> {
	const parties = await loadParties(userId, toSteamId);
	const { blockers, clashes, ready } = await checks(parties, now);
	if (!ready) {
		throw new HttpError(
			409,
			"MOVE_REFUSED",
			"This move is not possible right now. Nothing was moved",
			{ blockers, clashes }
		);
	}
	return await switchAccounts({ ...input, parties }, now);
}

/**
 * Move the player. Throws, with nothing written, when anything is in the way.
 * When it throws although this very move was made (another request was faster,
 * or the database answered too late to know), the move that was made is the
 * answer.
 */
export async function moveAccount(
	input: MoveInput,
	now = new Date()
): Promise<AccountMoveResult> {
	const { toSteamId, userId } = input;
	let made = await moveAlreadyMade(userId, toSteamId);
	const repeated = made !== null;
	if (!made) {
		try {
			({ move: made } = await checkAndSwitch(input, now));
		} catch (error) {
			made = await moveAlreadyMade(userId, toSteamId);
			if (!made) {
				throw isDuplicateKeyError(error) ? rowInTheWay() : error;
			}
		}
	}
	// Again for a repeat: the first request may have died right after it moved.
	if (made.status === "switched") {
		await afterMove(made, now);
	}
	return { move: toMoveView(made, userId), repeated };
}

/** "Try again": the background part of a move goes on where it stopped. */
export async function resumeMove(
	actor: StaffActor,
	userId: string
): Promise<AccountMoveResult> {
	const move = await restartMove(actor, userId);
	await wakeSweep();
	return { move: toMoveView(move, userId), repeated: true };
}

// The moment a player moves to another Steam account (#246): one transaction
// in which the two user accounts swap their Steam account. The player's user
// id, and with it every item, balance, ledger line and level, is not touched,
// so nothing can be lost or doubled. Either all of this happens or none of it:
//
//  1. bans, roles and an emptied target are checked once more, and as the last
//     step before the commit everything still open;
//  2. SteamID64, sign-in name and Steam link swap on user, profile, account;
//  3. the rows players are looked up by get the new SteamID64 (./paths.ts);
//  4. every sign-in of both accounts ends;
//  5. the account that now holds the old SteamID64 is locked;
//  6. the staff log line and the record of the move are written.
//
// What another request commits while this one runs is not visible in here, so
// the sign-ins and the open things are looked at once more after the commit
// (./move.ts and ./sweep.ts).
import { hasRole } from "@hype/auth/role-rank";
import {
	AccountModel,
	AccountMoveModel,
	FoundEntryModel,
	GamePlayerRevModel,
	InventoryItemModel,
	ItemDropModel,
	type mongoose,
	ProfileModel,
	UserModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { relabelSteamId } from "../../inventory/item-gateway-steam";
import { AdminError } from "../errors";
import { logStaffAction, type StaffActor } from "../logs";
import { banBlockers, openOnBoth } from "./blockers";
import { loadParties, type Parties, profileValues } from "./parties";
import { steamPaths, steamUpdate } from "./paths";
import { type Counts, findMove, type MoveRow } from "./record";
import { medalItemIds } from "./rows";
import { endSignIns, removeOtherSignIns } from "./sign-ins";

type Session = mongoose.ClientSession;

/** Shown to staff and stored on the locked account. */
export const LOCK_REASON = "This account was moved to another Steam account.";

const steamEmail = (steamId: string) => `${steamId}@steam.invalid`;

export interface MoveRequest {
	actor: StaffActor;
	/** What the checks before the transaction were made on. */
	parties: Parties;
	reason: string;
	/** Also remove every other way in (./sign-ins.ts), for a stolen account. */
	removeSignIns: boolean;
}

export interface MoveOutcome {
	move: MoveRow;
	/** True when an earlier call had made this move. */
	repeated: boolean;
}

const changed = () =>
	new AdminError(
		409,
		"MOVE_CHANGED",
		"One of the two accounts changed in the meantime. Nothing was moved. Look at the preview again"
	);

/** What may have changed since the checks: refuse, nothing was written yet. */
async function recheck(
	{ parties }: MoveRequest,
	now: Date,
	session: Session
): Promise<Parties> {
	const fresh = await loadParties(
		parties.from.user._id,
		parties.to.steamId,
		session
	);
	const same =
		fresh.from.steamId === parties.from.steamId &&
		String(fresh.to.user._id) === String(parties.to.user._id);
	const staff =
		hasRole(fresh.from.user.role, "mod") || hasRole(fresh.to.user.role, "mod");
	if (!same || staff) {
		throw changed();
	}
	const bans = [
		...(await banBlockers(fresh.from, "from", now, session)),
		...(await banBlockers(fresh.to, "to", now, session)),
	];
	const medals = await medalItemIds(session);
	const items = await InventoryItemModel.countDocuments({
		itemId: { $nin: medals },
		userId: fresh.to.user._id,
	}).session(session);
	const values = await profileValues(fresh.to.user._id, session);
	if (bans.length > 0 || items > 0 || values > 0) {
		throw changed();
	}
	return fresh;
}

/**
 * Each Steam login points at the other user from now on. The new one has to be
 * there already: a link made here would let in whoever owns that Steam
 * account, without a sign-in that proves the player does. The old one may be
 * missing (a player only ever seen in game) and then leads to the lock.
 */
async function swapSteamLinks(
	{ from, to }: Parties,
	now: Date,
	session: Session
): Promise<void> {
	const { matchedCount } = await AccountModel.updateOne(
		{ accountId: to.steamId, providerId: "steam", userId: to.user._id },
		{ $set: { updatedAt: now, userId: from.user._id } },
		{ session }
	);
	if (matchedCount !== 1) {
		throw changed();
	}
	await AccountModel.updateOne(
		{ accountId: from.steamId, providerId: "steam" },
		{
			$set: { updatedAt: now, userId: to.user._id },
			$setOnInsert: { createdAt: now },
		},
		{ session, upsert: true }
	);
}

/**
 * Swap the Steam account of the two users. Each SteamID64 is unique, so the
 * new account lets go of its own first. The last write also locks it.
 */
async function swapIdentity(
	{ from, to }: Parties,
	{ now, removeSignIns }: { now: Date; removeSignIns: boolean },
	session: Session
): Promise<void> {
	const player = from.user._id;
	const shell = to.user._id;
	await UserModel.updateOne(
		{ _id: shell },
		{
			$set: { email: `moving-${String(shell)}@steam.invalid` },
			$unset: { steamId: 1 },
		},
		{ session }
	);
	// An address that is not the made-up Steam one is the player's: it stays,
	// unless their other ways to sign in are removed as well.
	const email =
		removeSignIns || from.user.email === steamEmail(from.steamId)
			? steamEmail(to.steamId)
			: from.user.email;
	await UserModel.updateOne(
		{ _id: player },
		{ $set: { email, steamId: to.steamId, updatedAt: now } },
		{ session }
	);
	await UserModel.updateOne(
		{ _id: shell },
		{
			$set: {
				banExpires: null,
				// The sign-in check of Better Auth and `getActiveBan` (game servers,
				// transfers) read these three, so an old session or an in-game visit
				// is refused as well as a sign-in.
				banned: true,
				banReason: LOCK_REASON,
				email: steamEmail(from.steamId),
				movedAt: now,
				movedToId: player,
				steamId: from.steamId,
				updatedAt: now,
			},
		},
		{ session }
	);
	await ProfileModel.updateOne(
		{ userId: shell },
		{ $set: { steamId: `moving:${String(shell)}` } },
		{ session }
	);
	await ProfileModel.updateOne(
		{ userId: player },
		// The trade link is the old Steam account's: payouts must not go there.
		{ $set: { steamId: to.steamId, tradeUrl: "" } },
		{ session }
	);
	await ProfileModel.updateOne(
		{ userId: shell },
		{ $set: { steamId: from.steamId } },
		{ session }
	);
	await swapSteamLinks({ from, to }, now, session);
}

/** The locked account's own medals name the SteamID64 it has from now on. */
async function relabelMedals(
	{ from, to }: Parties,
	session: Session
): Promise<void> {
	const filter = { steamId: to.steamId, userId: to.user._id };
	const update = { $set: { steamId: from.steamId } };
	await relabelSteamId(
		to.user._id,
		{ from: to.steamId, to: from.steamId },
		session
	);
	await FoundEntryModel.collection.updateMany(filter, update, { session });
	await ItemDropModel.collection.updateMany(filter, update, { session });
}

/** Give the rows players are looked up by the new SteamID64. */
async function rewriteLivePaths(
	{ from, to }: Parties,
	session: Session
): Promise<Counts> {
	const counts: Counts = {};
	await GamePlayerRevModel.deleteMany({ steamId: to.steamId }, { session });
	await GamePlayerRevModel.updateOne(
		{ steamId: from.steamId },
		{ $set: { steamId: to.steamId } },
		{ session }
	);
	for (const at of steamPaths()) {
		if (!at.live) {
			continue;
		}
		const { arrayFilters, filter, update } = steamUpdate(
			at,
			from.steamId,
			to.steamId
		);
		// biome-ignore lint/performance/noAwaitInLoops: one transaction runs its writes in order
		const { modifiedCount } = await at.model.collection.updateMany(
			at.ownerPath
				? { ...filter, [at.ownerPath]: { $ne: to.user._id } }
				: filter,
			update,
			{ session, ...(arrayFilters.length > 0 ? { arrayFilters } : {}) }
		);
		if (modifiedCount > 0) {
			counts[at.collection] = (counts[at.collection] ?? 0) + modifiedCount;
		}
	}
	return counts;
}

/**
 * The last look before the commit. Read without the session on purpose: inside
 * the transaction only its own snapshot shows, and a trade opened since then
 * would be missed. What the new account holds (./rows.ts) is counted before
 * and after the move instead: that takes long and would hold the transaction
 * open.
 */
async function refuseOpenThings(parties: Parties): Promise<void> {
	const open = await openOnBoth(parties);
	if (open.length > 0) {
		throw changed();
	}
}

/** Make the move, or return the one an earlier call made. */
export function switchAccounts(
	request: MoveRequest,
	now: Date
): Promise<MoveOutcome> {
	const { actor, parties, reason, removeSignIns } = request;
	const player = parties.from.user._id;
	const { steamId: toSteamId } = parties.to;
	return withTransaction(async (session) => {
		const made = await findMove(player, toSteamId, session);
		if (made) {
			return { move: made, repeated: true };
		}
		const fresh = await recheck(request, now, session);
		await swapIdentity(fresh, { now, removeSignIns }, session);
		const rewritten = await rewriteLivePaths(fresh, session);
		await relabelMedals(fresh, session);
		const pair = {
			fromSteamId: fresh.from.steamId,
			shellUserId: fresh.to.user._id,
			toSteamId,
			userId: player,
		};
		await endSignIns(pair, session);
		const removedLinks = removeSignIns
			? await removeOtherSignIns(player, now, session)
			: null;
		const removed = removeSignIns
			? ", removed the email address, the linked accounts and the connected sites, and closed the apps"
			: "";
		await logStaffAction(
			actor,
			`moved "${fresh.from.steamId}" to the Steam account "${toSteamId}" and locked the old account${removed} (${reason})`,
			{ on: { target: `user:${String(player)}` }, session }
		);
		const [row] = await AccountMoveModel.create(
			[
				{
					...pair,
					createdAt: now,
					reason,
					removedLinks,
					removedSignIns: removeSignIns,
					rewritten,
					startedById: actor.id,
				},
			],
			{ session }
		);
		if (!row) {
			throw new Error("account move: the record was not written");
		}
		await refuseOpenThings(fresh);
		return { move: row.toObject() as MoveRow, repeated: false };
	});
}

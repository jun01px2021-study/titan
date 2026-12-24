// The two accounts of a move (#246), read the same way by the preview, the
// checks and the switch.
import { AccountModel, type mongoose, ProfileModel, UserModel } from "@hype/db";
import { CURRENCY_FIELDS } from "@hype/db/lib/wallet";

import { AdminError } from "../errors";

type Id = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

export interface MoveUser {
	_id: Id;
	banExpires?: Date | null;
	banned?: boolean | null;
	email: string;
	image?: string | null;
	movedAt?: Date | null;
	name: string;
	role?: string | null;
	steamId?: string | null;
}

/** One side of the move. */
export interface Party {
	steamId: string;
	user: MoveUser;
}

export interface Parties {
	/** The player. Their user id is the one that lives on. */
	from: Party;
	/** The new Steam account's own account: it becomes the locked one. */
	to: Party;
}

const USER_FIELDS = {
	banExpires: 1,
	banned: 1,
	email: 1,
	image: 1,
	movedAt: 1,
	name: 1,
	role: 1,
	steamId: 1,
} as const;

/**
 * Both accounts, or a refusal that says what to do. The new Steam account has
 * to have signed in once: that is the proof that somebody can sign in with it.
 * The Steam link is what a sign-in leaves; a user row alone is no proof, since
 * a game server makes one for everybody it sees.
 */
export async function loadParties(
	userId: Id | string,
	toSteamId: string,
	session: Session | null = null
): Promise<Parties> {
	const player = await UserModel.findById(userId, USER_FIELDS)
		.session(session)
		.lean<MoveUser>();
	if (!player) {
		throw new AdminError(404, "NOT_FOUND", "User not found");
	}
	if (!player.steamId) {
		throw new AdminError(
			409,
			"NO_STEAM_ACCOUNT",
			"This account has no Steam account to move from"
		);
	}
	if (player.steamId === toSteamId) {
		throw new AdminError(
			409,
			"SAME_ACCOUNT",
			"The player is already on this Steam account"
		);
	}
	const target = await UserModel.findOne({ steamId: toSteamId }, USER_FIELDS)
		.session(session)
		.lean<MoveUser>();
	const signedIn =
		target &&
		(await AccountModel.exists({
			accountId: toSteamId,
			providerId: "steam",
			userId: target._id,
		}).session(session));
	if (!(target && signedIn)) {
		throw new AdminError(
			409,
			"TARGET_NOT_SIGNED_IN",
			"Nobody has signed in with the new Steam account yet. Ask the player to sign in with it once, then try again"
		);
	}
	return {
		from: { steamId: player.steamId, user: player },
		to: { steamId: toSteamId, user: target },
	};
}

/** What a profile holds that would be lost behind the lock. */
const VALUE_FIELDS = [...CURRENCY_FIELDS, "gemsWithdrawable", "score"] as const;

type ValueRow = Partial<
	Record<(typeof VALUE_FIELDS)[number], number | null>
> & {
	plusUntil?: Date | null;
};

/** How many balances, XP and Titan+ time the profile of `userId` holds. */
export async function profileValues(
	userId: Id,
	session: Session | null = null
): Promise<number> {
	const fields = Object.fromEntries(
		[...VALUE_FIELDS, "plusUntil"].map((name) => [name, 1])
	);
	const row = await ProfileModel.findOne({ userId }, fields)
		.session(session)
		.lean<ValueRow>();
	if (!row) {
		return 0;
	}
	const held = VALUE_FIELDS.filter((name) => (row[name] ?? 0) !== 0).length;
	return held + (row.plusUntil ? 1 : 0);
}

/** The player's wallets as the preview shows them. */
export async function balancesOf(userId: Id): Promise<Record<string, number>> {
	const fields = Object.fromEntries(CURRENCY_FIELDS.map((name) => [name, 1]));
	const row = await ProfileModel.findOne({ userId }, fields).lean<
		Partial<Record<(typeof CURRENCY_FIELDS)[number], number>>
	>();
	return Object.fromEntries(
		CURRENCY_FIELDS.map((name) => [name, row?.[name] ?? 0])
	);
}

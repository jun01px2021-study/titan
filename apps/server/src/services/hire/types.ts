// What the hire services share: the row shapes and the context a change runs
// in (site request, game event or job).
import type {
	HireEnd,
	HireKind,
	HireStatus,
	HireWait,
} from "@hype/contracts/hire-rules";
import { type mongoose, ProfileModel } from "@hype/db";

import { hireError } from "./errors";

export type Id = mongoose.Types.ObjectId;
export type Session = mongoose.ClientSession;

export interface HireCtx {
	/** Tells the game server a balance changed (game events only). */
	gems?: (steamId: string, gems: number) => void;
	/** The server's clock, never the plugin's. */
	now: Date;
	/** The event transaction when a game event runs this. */
	session?: Session;
}

export interface OfferRow {
	_id: Id;
	active: boolean;
	kind: HireKind;
	maxMinutes: number;
	minMinutes: number;
	note: string;
	pricePerMinute: number;
	steamId: string;
	updatedAt: Date;
	userId: Id;
}

export interface JobRow {
	_id: Id;
	acceptedAt: Date | null;
	answerBy: Date;
	askerId: Id;
	busyIds: Id[];
	createdAt: Date;
	dueSeenAt: Date | null;
	endedAt: Date | null;
	endedWhy: HireEnd | null;
	feeGems: number;
	feePercent: number;
	heldGems: number;
	hirerId: Id;
	hirerSteamId: string;
	lastWorkAt: Date | null;
	minutes: number;
	offerId: Id;
	open: boolean;
	paidGems: number;
	pricePerMinute: number;
	refundedGems: number;
	serverId: Id;
	status: HireStatus;
	targetId: Id;
	targetSteamId: string;
	waitUntil: Date | null;
	waitWhy: HireWait | null;
	workedSeconds: number;
}

export interface Me {
	gems: number;
	steamId: string;
	userId: Id;
}

/** The player's Steam account and gems. */
export async function playerOf(
	userId: Id | string,
	session?: Session
): Promise<Me> {
	const row = await ProfileModel.findOne(
		{ userId },
		{ gems: 1, steamId: 1, userId: 1 }
	)
		.session(session ?? null)
		.lean<{ gems?: number; steamId?: string; userId: Id } | null>();
	if (!row?.steamId) {
		throw hireError("notAllowed", "Connect your Steam account first.");
	}
	return { gems: row.gems ?? 0, steamId: row.steamId, userId: row.userId };
}

export const secondsAfter = (at: Date, seconds: number): Date =>
	new Date(at.getTime() + seconds * 1000);

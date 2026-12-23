// Shared pieces of the Secret Santa services: the error class, lean document
// shapes, server-side constants and the notification helper.
import { DomainError } from "@hype/contracts/errors";
import { type mongoose, NotificationModel } from "@hype/db";

import type { MarkRead } from "../inventory/copy-marks";
import type { StoredItemOrigin } from "../inventory/item-origin";
import { GIFT_BLOCKED_FUNCTION_RE } from "../market/tradable";

export type ObjectId = mongoose.Types.ObjectId;
export type Session = mongoose.ClientSession;
export type Id = string | ObjectId;

/**
 * Default per-item minimum: $1.00 of credits, so any item with a shop value
 * can be a gift (#937). The first default, "about 1 refined" ($270.00), left
 * most inventories greyed out and was lowered on the 2026 event by root.
 * Each event stores its own `minItemValueCents` (this is the default), which
 * root can change from the staff panel.
 */
export const SANTA_MIN_ITEM_VALUE_CENTS = 100;

/** Upper bound of a staff-set minimum ($100 000.00). */
export const SANTA_MIN_ITEM_VALUE_CAP = 10_000_000;

/** Currency stand-ins that are never a gift: the shared rule of ../market/tradable.ts. */
export const SANTA_BLOCKED_FUNCTION_RE = GIFT_BLOCKED_FUNCTION_RE;

/** Path every Secret Santa notification links to. */
export const SANTA_PATH = "/secret-santa";

export class SantaError extends DomainError {
	declare readonly status: 400 | 403 | 404 | 409;
	constructor(
		status: SantaError["status"],
		code: string,
		message: string,
		details?: unknown
	) {
		super(status, code, message, details);
		this.name = "SantaError";
	}
}

/** The signed-in player. */
export interface SantaActor {
	name: string;
	role: string;
	steamId: string;
	userId: string;
}

export interface EventDoc {
	_id: ObjectId;
	cancelledAt?: Date | null;
	cancelReason?: string | null;
	deliverAt: Date;
	deliveredAt?: Date | null;
	/** Set by the final matching run after joining closes. */
	finalizedAt?: Date | null;
	minItemValueCents: number;
	notices?: Record<string, Date>;
	opensAt: Date;
	signupClosesAt: Date;
	signupOpensAt: Date;
	status: "active" | "cancelled";
	year: number;
}

export interface EntryDoc {
	_id: ObjectId;
	eventId: ObjectId;
	matchedAt?: Date | null;
	recipientId?: ObjectId | null;
	rev?: number;
	santaId?: ObjectId | null;
	state: "waiting" | "matched" | "returned";
	steamId: string;
	userId: ObjectId;
}

/** A copy in a parcel, with every field of the copy (@hype/db parcel-parts). */
export interface ParcelItemDoc extends MarkRead {
	inventoryItemId: ObjectId;
	itemId: ObjectId;
	legacyId?: number | string | null;
	/** An earlier gift origin of the copy (#1053), carried through. */
	origin?: StoredItemOrigin | null;
	paidPrice?: number | null;
	quantity?: number | null;
	valueCents?: number | null;
	/** A Gift Wrap present (#1351), carried through the parcel. */
	wrap?: { at: Date; by: ObjectId } | null;
}

export interface ParcelDoc {
	_id: ObjectId;
	autoDelivered?: boolean;
	card: string;
	createdAt: Date;
	eventId: ObjectId;
	items: ParcelItemDoc[];
	live?: boolean;
	/** The giver kept the gift off the drops feed (#1061). */
	offFeed?: boolean | null;
	openedAt?: Date | null;
	paper: string;
	recipientId?: ObjectId | null;
	returnedAt?: Date | null;
	returnedReason?: string | null;
	santaId: ObjectId;
	santaSteamId: string;
	state: "wrapped" | "opened" | "returned";
}

export const sameId = (a: unknown, b: unknown): boolean =>
	a !== null && a !== undefined && String(a) === String(b);

const MONTHS = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec",
] as const;

/** "21 Dec 2026, 00:00 UTC": schedule times in notifications are always UTC. */
export function utcLabel(date: Date): string {
	const two = (n: number) => String(n).padStart(2, "0");
	const month = MONTHS[date.getUTCMonth()] ?? "";
	return `${date.getUTCDate()} ${month} ${date.getUTCFullYear()}, ${two(date.getUTCHours())}:${two(date.getUTCMinutes())} UTC`;
}

export interface SantaNotice {
	message: string;
	recipientId: Id;
	title: string;
	/** Machine type, `santa.<what>`. */
	type: string;
}

/**
 * Insert notifications (inside the caller's transaction when `session` is
 * given). They never carry a `senderId`: a notice about a parcel must not name
 * the Santa.
 */
export async function santaNotify(
	notices: SantaNotice[],
	session?: Session | null
): Promise<void> {
	if (notices.length === 0) {
		return;
	}
	await NotificationModel.insertMany(
		notices.map((n) => ({
			category: "system" as const,
			message: n.message,
			payload: { href: SANTA_PATH },
			recipientId: n.recipientId,
			title: n.title,
			type: n.type,
		})),
		session ? { session } : {}
	);
}

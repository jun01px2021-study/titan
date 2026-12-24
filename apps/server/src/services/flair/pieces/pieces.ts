// The nameplates, avatar frames and name styles a player designed and wears
// themselves (#1630, routes/flair-pieces.ts).
//
// A design is its own Flair id (@hype/contracts/flair-piece), so wearing one is
// that id in its slot on the Profile, next to any other look. Only this file
// writes such an id there: equipFlair (../flair.ts) refuses it. Saving a worn
// design changes the id in the same transaction.
//
// When Titan+ ends nothing here is deleted or changed: ../ref.ts stops showing
// the design, and shows it again on renewal. Until then the designs can be read
// and deleted, not changed or worn.
import type { FlairLoadout } from "@hype/contracts/flair-catalog";
import {
	type FlairPiece,
	idOfPiece,
	pieceOfId,
} from "@hype/contracts/flair-piece";
import type { PieceKind } from "@hype/contracts/flair-piece-id";
import {
	LOOK_PIECE_MAX,
	type LookPiece,
	type LookPieceBody,
	type LookPieceSaved,
	type LookPieces,
} from "@hype/contracts/look-pieces";
import { LookPieceModel, type mongoose, ProfileModel } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import { isPlusActive } from "../../core/badges";
import { removeUnusedPictures } from "../../social/draft-pictures";
import { equippedFlair } from "../flair";
import { writeWorn } from "../put-on";
import { takeOffUpdate } from "../take-off";
import { checkedPiece } from "./check";
import {
	pieceLimit,
	pieceNotFound,
	pieceWrongKind,
	plusRequired,
} from "./errors";
import { picturesOf } from "./pictures";

type UserId = mongoose.Types.ObjectId;

/** The signed-in player. */
export interface PieceOwner {
	plusUntil?: Date | null;
	steamId: string;
	userId: UserId;
}

interface PieceRow {
	_id: UserId;
	createdAt: Date;
	kind: PieceKind;
	name: string;
	piece: string;
	updatedAt: Date;
}

const toPiece = (row: PieceRow): LookPiece => ({
	createdAt: row.createdAt.toISOString(),
	id: String(row._id),
	kind: row.kind,
	name: row.name,
	piece: row.piece,
	updatedAt: row.updatedAt.toISOString(),
});

function assertPlus({ plusUntil }: PieceOwner, now: Date): void {
	if (!isPlusActive(plusUntil, now)) {
		throw plusRequired();
	}
}

/** Matches the player only while `piece` is in its slot. */
const wearing = (userId: UserId, { kind, piece }: PieceRow) => ({
	[`flair.${kind}`]: piece,
	userId,
});

/** The sent design, checked, and whether that changed it. */
async function keptPiece(
	userId: UserId,
	id: string
): Promise<{ fixed: boolean; id: string; kind: PieceKind }> {
	// The route's schema only lets a readable id through.
	const sent = pieceOfId(id) as FlairPiece;
	const kept = idOfPiece(await checkedPiece(userId, sent), false);
	return { fixed: kept !== id, id: kept, kind: sent.kind };
}

/** The player's designs, in the order they were made room for. */
export async function listPieces(
	{ plusUntil, userId }: PieceOwner,
	now = new Date()
): Promise<LookPieces> {
	const [rows, profile] = await Promise.all([
		LookPieceModel.find({ userId }).sort({ slot: 1 }).lean<PieceRow[]>(),
		ProfileModel.findOne({ userId }, { flair: 1 }).lean<{
			flair?: Partial<Record<PieceKind, string>>;
		}>(),
	]);
	return {
		limit: LOOK_PIECE_MAX,
		pieces: rows.map(toPiece),
		plus: isPlusActive(plusUntil, now),
		worn: rows
			.filter(({ kind, piece }) => profile?.flair?.[kind] === piece)
			.map(({ _id }) => String(_id)),
	};
}

/** The first free place, or undefined when every one is taken. */
async function freeSlot(userId: UserId) {
	const rows = await LookPieceModel.find({ userId }, { slot: 1 }).lean<
		{ slot: number }[]
	>();
	const taken = new Set(rows.map(({ slot }) => slot));
	return Array.from({ length: LOOK_PIECE_MAX }, (_, slot) => slot).find(
		(slot) => !taken.has(slot)
	);
}

/** A new design. A sixth one is refused. */
export async function createPiece(
	owner: PieceOwner,
	{ name, piece }: LookPieceBody,
	now = new Date()
): Promise<LookPieceSaved> {
	assertPlus(owner, now);
	const { userId } = owner;
	const { fixed, id, kind } = await keptPiece(userId, piece);
	const row = { createdAt: now, kind, name, piece: id, updatedAt: now };
	// Two new designs at once can want the same place: the later one looks again.
	for (let attempt = 0; attempt < LOOK_PIECE_MAX; attempt += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: a retry needs the last result
		const slot = await freeSlot(userId);
		if (slot === undefined) {
			break;
		}
		try {
			const made = await LookPieceModel.create({ ...row, slot, userId });
			return { fixed, piece: toPiece({ ...row, _id: made._id }) };
		} catch (error) {
			if (!isDuplicateKeyError(error)) {
				throw error;
			}
		}
	}
	throw pieceLimit();
}

/** Changes a design. When it is worn, everyone sees the change at once. */
export async function savePiece(
	owner: PieceOwner,
	id: string,
	{ name, piece }: LookPieceBody,
	now = new Date()
): Promise<LookPieceSaved> {
	assertPlus(owner, now);
	const { userId } = owner;
	const kept = await keptPiece(userId, piece);
	const saved = { name, piece: kept.id, updatedAt: now };
	const before = await withTransaction(async (session) => {
		const row = await LookPieceModel.findOneAndUpdate(
			{ _id: id, userId },
			{ $set: saved },
			{ returnDocument: "before", session }
		).lean<PieceRow>();
		if (!row) {
			throw pieceNotFound();
		}
		if (row.kind !== kept.kind) {
			// Thrown inside the transaction, so the write above never happened.
			throw pieceWrongKind();
		}
		await ProfileModel.updateOne(
			wearing(userId, row),
			{ $set: { [`flair.${row.kind}`]: kept.id } },
			{ session }
		);
		return row;
	});
	await removeUnusedPictures(userId, picturesOf(before.piece));
	return { fixed: kept.fixed, piece: toPiece({ ...before, ...saved }) };
}

/** Puts a design in its slot, on top of a worn theme like any single piece. */
export async function wearPiece(
	owner: PieceOwner,
	id: string,
	now = new Date()
): Promise<{ equipped: FlairLoadout }> {
	assertPlus(owner, now);
	const { steamId, userId } = owner;
	await withTransaction(async (session) => {
		// A write, so a save or delete at the same moment cannot slip between.
		const row = await LookPieceModel.findOneAndUpdate(
			{ _id: id, userId },
			{ $set: { wornAt: now } },
			{ returnDocument: "after", session }
		).lean<PieceRow>();
		if (!row) {
			throw pieceNotFound();
		}
		await writeWorn(
			steamId,
			row.kind,
			{ $set: { [`flair.${row.kind}`]: row.piece } },
			{ now, session }
		);
	});
	return { equipped: await equippedFlair(steamId, now) };
}

/** Deletes the design, takes it off, and removes a picture nothing else uses. */
export async function deletePiece(
	{ userId }: PieceOwner,
	id: string
): Promise<void> {
	const row = await withTransaction(async (session) => {
		const deleted = await LookPieceModel.findOneAndDelete(
			{ _id: id, userId },
			{ session }
		).lean<PieceRow>();
		if (!deleted) {
			throw pieceNotFound();
		}
		// Two designs can be the same look: the one left keeps it on.
		const twin = await LookPieceModel.exists({
			piece: deleted.piece,
			userId,
		}).session(session);
		if (!twin) {
			await ProfileModel.updateOne(
				wearing(userId, deleted),
				takeOffUpdate([deleted.kind]),
				{ session }
			);
		}
		return deleted;
	});
	await removeUnusedPictures(userId, picturesOf(row.piece));
}

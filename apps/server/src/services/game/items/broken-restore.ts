// Brings back the kept weapons a break deleted before broken weapons stayed in
// the inventory (#1599). Run by scripts/restore-broken-weapons.ts; safe to run
// again.
//
// A deleted copy left its item history: who had it, its number and its row id.
// Its stats are in the game event of the pickup, which the first history entry
// names and which is saved for 400 days. The weapon is rebuilt from that event
// the way the pickup built it (./weapons.ts), and comes back Broken.
import {
	GameEventModel,
	ItemDropModel,
	ItemHistoryModel,
	mongoose,
	ProfileModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import { itemsWeaponKeep, KeptWeapon } from "@hype/game-contract";

import {
	type BrokenCopy,
	restoreBrokenCopy,
} from "../../inventory/item-gateway-restore";
import type { ItemRef } from "../../inventory/item-history";
import { ensureKeptWeaponDef } from "../../inventory/kept-weapon-def";
import type { ObjectId } from "../core/types";
import { storedWeapon } from "./weapons";

/** From here on a weapon that breaks stays in the inventory. */
export const BROKEN_WEAPONS_STAY_FROM = new Date("2026-12-23T13:30:00Z");

/** Weapons wear since 23 Dec: no older entry can be of a break, so none is read. */
const FIRST_ENTRY = mongoose.Types.ObjectId.createFromTime(
	Date.UTC(2026, 11, 23) / 1000
);
/** The longest the live database may work on the list. */
const READ_MS = 60_000;

/** The history entry of a copy that a break deleted. */
interface EndedCopy {
	at: Date;
	fromUserId?: ObjectId | null;
	refId?: string | null;
	refType?: string | null;
	rowId?: ObjectId | null;
	seq: number;
	serial: number;
}

interface FirstEntry {
	at: Date;
	itemId: ObjectId;
	refId?: string | null;
	refType?: string | null;
}

/** Why a weapon cannot come back. */
export const LEFT_OUT = ["no player", "no pickup saved"] as const;
type LeftOut = (typeof LEFT_OUT)[number];

export interface RestoreResult {
	/** Back in the inventory since an earlier run. */
	already: number;
	failed: { error: string; serial: number }[];
	/** Weapons a break deleted before the cutoff. */
	found: number;
	leftOut: Record<LeftOut, number>;
	/** Players the weapons of `toRestore` belong to. */
	players: number;
	restored: number;
	toRestore: number;
}

type Restorable = Omit<BrokenCopy, "itemId">;

const refOf = ({ refId, refType }: EndedCopy): ItemRef | undefined =>
	refId && refType ? { id: refId, type: refType } : undefined;

/** The weapon as the pickup stored it, or null when that event is gone. */
async function pickedUp(
	serial: number
): Promise<{ createdAt: Date; weapon: KeptWeapon } | null> {
	const first = await ItemHistoryModel.findOne(
		{ event: "created", seq: 0, serial },
		{ at: 1, itemId: 1, refId: 1, refType: 1 }
	).lean<FirstEntry>();
	if (!first?.refId || first.refType !== "GameEvent") {
		return null;
	}
	const [event, drop] = await Promise.all([
		GameEventModel.findOne(
			{ _id: first.refId, type: itemsWeaponKeep.type },
			{ payload: 1, serverId: 1 }
		).lean<{ payload?: unknown; serverId: ObjectId }>(),
		// The drops feed has the name the server had that day.
		ItemDropModel.findOne(
			{ itemId: first.itemId, serial },
			{ serverName: 1 }
		).lean<{ serverName?: string }>(),
	]);
	const kept = KeptWeapon.safeParse(event?.payload);
	if (!(event && kept.success)) {
		return null;
	}
	const server = {
		id: event.serverId,
		map: kept.data.from?.map ?? "",
		name: drop?.serverName ?? "",
	};
	return { createdAt: first.at, weapon: storedWeapon(kept.data, server) };
}

/** What a deleted weapon comes back as, or why it stays away. */
async function planCopy(ended: EndedCopy): Promise<Restorable | LeftOut> {
	const userId = ended.fromUserId;
	const [profile, kept] = await Promise.all([
		userId && ProfileModel.findOne({ userId }, { steamId: 1 }).lean(),
		pickedUp(ended.serial),
	]);
	if (!(userId && profile?.steamId)) {
		return "no player";
	}
	if (!(kept && ended.rowId)) {
		return "no pickup saved";
	}
	return {
		brokenAt: ended.at,
		createdAt: kept.createdAt,
		endSeq: ended.seq,
		id: ended.rowId,
		owner: { steamId: profile.steamId, userId },
		ref: refOf(ended),
		serial: ended.serial,
		weapon: kept.weapon,
	};
}

const restoreOne = (copy: Restorable): Promise<boolean> =>
	withTransaction(async (session) => {
		const def = await ensureKeptWeaponDef(copy.weapon, session);
		return restoreBrokenCopy({ ...copy, itemId: def._id }, session);
	});

/** Every weapon a break deleted before `before`. Puts them back only with `write`. */
export async function restoreBrokenWeapons({
	before = BROKEN_WEAPONS_STAY_FROM,
	write,
}: {
	before?: Date;
	write: boolean;
}): Promise<RestoreResult> {
	const ended = await ItemHistoryModel.find(
		{
			_id: { $gte: FIRST_ENTRY },
			at: { $lt: before },
			event: "destroyed",
			via: "worn-out",
		},
		{ at: 1, fromUserId: 1, refId: 1, refType: 1, rowId: 1, seq: 1, serial: 1 }
	)
		.sort({ _id: 1 })
		.maxTimeMS(READ_MS)
		.lean<EndedCopy[]>();
	const result: RestoreResult = {
		already: 0,
		failed: [],
		found: ended.length,
		leftOut: { "no pickup saved": 0, "no player": 0 },
		players: 0,
		restored: 0,
		toRestore: 0,
	};
	const players = new Set<string>();
	for (const entry of ended) {
		const { seq, serial } = entry;
		// biome-ignore lint/performance/noAwaitInLoops: one weapon at a time keeps a live database quiet
		if (await ItemHistoryModel.exists({ seq: { $gt: seq }, serial })) {
			result.already += 1;
			continue;
		}
		const copy = await planCopy(entry);
		if (typeof copy === "string") {
			result.leftOut[copy] += 1;
			continue;
		}
		result.toRestore += 1;
		players.add(String(copy.owner.userId));
		if (!write) {
			continue;
		}
		try {
			if (await restoreOne(copy)) {
				result.restored += 1;
			}
		} catch (error) {
			result.failed.push({
				error: error instanceof Error ? error.message : String(error),
				serial,
			});
		}
	}
	result.players = players.size;
	return result;
}

// Starting a personal cheat code, shared by the game (`store.use`, ./cheats.ts)
// and the website (services/inventory/use.ts, the Double XP code only). It
// needs the database and the contract only, so the inventory can import it
// without a cycle.
import { CheatCodeLockModel, CheatCodeModel } from "@hype/db";
import {
	CHEAT_PERSONAL_CAP_SECONDS,
	type CheatCodeDef,
	type CheatCodeUse,
} from "@hype/game-contract";

import type { ClientSession, ObjectId } from "../core/types";

const MS = 1000;
export const unix = (d: Date) => Math.floor(d.getTime() / MS);

/**
 * Serialise activations of one server or player: the first write of the
 * transaction hits the same row, so a concurrent activation hits a
 * WriteConflict, is retried and then sees this one's code.
 */
export async function lockCheats(
	session: ClientSession,
	key: string
): Promise<void> {
	await CheatCodeLockModel.updateOne(
		{ key },
		{ $inc: { n: 1 } },
		{ session, upsert: true }
	);
}

export const toUse = (
	def: CheatCodeDef,
	expiresAt: Date,
	extended: boolean
): CheatCodeUse => ({
	expiresAt: unix(expiresAt),
	extended,
	key: def.key,
	kind: def.kind,
	name: def.name,
	word: def.word,
});

/** Why a code at its longest time is refused; the caller keeps the item. */
export const cheatCappedMessage = (def: CheatCodeDef): string =>
	`${def.name} is already active for the longest time allowed (${CHEAT_PERSONAL_CAP_SECONDS / 60} minutes). The item was not consumed.`;

export interface PersonalCodeInput {
	def: CheatCodeDef;
	/** Unique id of the use: a repeated use can never write a second row. */
	eventId: string;
	name: string;
	now: Date;
	owner: { steamId: string; userId: ObjectId };
	/** The game server it was used on; null on the website. */
	serverId: ObjectId | null;
	session: ClientSession;
}

/**
 * Switch on `def` for one player, or extend it while it runs (never past
 * CHEAT_PERSONAL_CAP_SECONDS from now). Null when it already runs for the
 * longest time allowed: nothing is written then. The caller consumes the unit
 * in the same transaction.
 */
export async function runPersonalCode({
	def,
	eventId,
	name,
	now,
	owner,
	serverId,
	session,
}: PersonalCodeInput): Promise<CheatCodeUse | null> {
	await lockCheats(session, `user:${String(owner.userId)}`);
	const cap = now.getTime() + CHEAT_PERSONAL_CAP_SECONDS * MS;
	const active = await CheatCodeModel.findOne(
		{
			expiresAt: { $gt: now },
			key: def.key,
			kind: "personal",
			userId: owner.userId,
		},
		{ expiresAt: 1 },
		{ session }
	)
		.sort({ expiresAt: -1 })
		.lean<{ _id: ObjectId; expiresAt: Date }>();
	if (active) {
		const from = active.expiresAt.getTime();
		const to = Math.min(from + def.seconds * MS, cap);
		const added = Math.floor((to - from) / MS);
		if (added < 1) {
			return null;
		}
		const expiresAt = new Date(from + added * MS);
		await CheatCodeModel.updateOne(
			{ _id: active._id },
			{ $inc: { seconds: added }, $set: { expiresAt } },
			{ session }
		);
		return toUse(def, expiresAt, true);
	}
	const expiresAt = new Date(Math.min(now.getTime() + def.seconds * MS, cap));
	await CheatCodeModel.create(
		[
			{
				eventId,
				expiresAt,
				key: def.key,
				kind: "personal",
				name,
				seconds: def.seconds,
				serverId,
				startedAt: now,
				steamId: owner.steamId,
				userId: owner.userId,
			},
		],
		{ session }
	);
	return toUse(def, expiresAt, false);
}

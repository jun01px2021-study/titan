// The saved loadouts a player wears on Titan's servers, one per class and
// loadout preset (#1726). A row points at the player's own loadout, so an edit
// shows in game without picking it again; the game hears of it through the
// watch on this collection (services/game/items). Only looks: nothing here
// touches the inventory.

import type { ActiveLoadout } from "@hype/contracts/tf2-creations/active";
import type { TfClass } from "@hype/contracts/tf2-creations/common";
import { loadoutContract } from "@hype/contracts/tf2-creations/loadout";
import {
	type mongoose,
	Tf2ActiveLoadoutModel,
	Tf2CreationModel,
	type Tf2CreationRecord,
} from "@hype/db";
import { ambientSession } from "@hype/db/lib/tx";
import { z } from "zod";

import { retryOnDuplicate } from "../../workshop/social-tx";

type Id = string | mongoose.Types.ObjectId;

/** An active loadout with its document. */
export interface WornLoadout {
	class: TfClass;
	record: Tf2CreationRecord;
}

/** A stored loadout's class. */
const payloadClass = z.object({ class: loadoutContract.payload.shape.class });
export const classOf = (record: Pick<Tf2CreationRecord, "payload">): TfClass =>
	payloadClass.parse(record.payload).class;

/** The user's active loadouts in some presets. A row whose loadout is gone, or
 * is for another class by now, counts as none. */
export async function wornInPresets(
	userId: Id,
	presets: readonly number[],
	session: mongoose.ClientSession | null = ambientSession()
): Promise<(WornLoadout & { preset: number })[]> {
	const rows = await Tf2ActiveLoadoutModel.find({
		preset: { $in: presets },
		userId,
	})
		.session(session)
		.lean();
	if (rows.length === 0) {
		return [];
	}
	const records = await Tf2CreationModel.find({
		_id: { $in: rows.map((row) => row.creationId) },
		kind: loadoutContract.kind,
		userId,
	})
		.session(session)
		.lean();
	const byId = new Map(records.map((record) => [String(record._id), record]));
	return rows.flatMap((row) => {
		const record = byId.get(String(row.creationId));
		return record && classOf(record) === row.class
			? [{ class: row.class, preset: row.preset, record }]
			: [];
	});
}

/** The user's active loadouts in one preset. */
export const wornLoadouts = (
	userId: Id,
	preset: number
): Promise<WornLoadout[]> => wornInPresets(userId, [preset]);

export async function activeLoadouts(
	userId: Id,
	preset: number
): Promise<ActiveLoadout[]> {
	const worn = await wornLoadouts(userId, preset);
	return worn.map(({ class: tfClass, record }) => ({
		class: tfClass,
		name: record.name,
		slug: record.slug,
	}));
}

/** Wears one of the owner's loadouts, in place of the one its class had. */
export async function wearLoadout(
	record: Tf2CreationRecord,
	preset: number
): Promise<TfClass> {
	const tfClass = classOf(record);
	await retryOnDuplicate(() =>
		Tf2ActiveLoadoutModel.updateOne(
			{ class: tfClass, preset, userId: record.userId },
			{ $set: { creationId: record._id } },
			{ upsert: true }
		)
	);
	return tfClass;
}

/** The class wears the player's own Steam items again. */
export async function clearLoadout(
	userId: Id,
	tfClass: TfClass,
	preset: number
): Promise<void> {
	await Tf2ActiveLoadoutModel.deleteOne({ class: tfClass, preset, userId });
}

/** After an edit: the game reads the loadout again. One that is for another
 * class now is no longer worn. */
export async function loadoutChanged(record: Tf2CreationRecord): Promise<void> {
	const tfClass = classOf(record);
	await Tf2ActiveLoadoutModel.deleteMany({
		class: { $ne: tfClass },
		creationId: record._id,
	});
	await Tf2ActiveLoadoutModel.updateMany(
		{ creationId: record._id },
		{ $set: { updatedAt: new Date() } }
	);
}

/** With a deleted loadout, in its transaction. */
export async function loadoutRemoved(
	record: Tf2CreationRecord,
	session: mongoose.ClientSession
): Promise<void> {
	await Tf2ActiveLoadoutModel.deleteMany({ creationId: record._id }).session(
		session
	);
}

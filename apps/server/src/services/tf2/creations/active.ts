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
import { leaveDrafts, sameItems } from "./drafts";

type Id = string | mongoose.Types.ObjectId;

/** An active loadout with its document. */
export interface WornLoadout {
	class: TfClass;
	record: Tf2CreationRecord;
	/** The saved loadout its unsaved picks began with. */
	savedId: mongoose.Types.ObjectId | null;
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
			? [
					{
						class: row.class,
						preset: row.preset,
						record,
						savedId: row.savedId ?? null,
					},
				]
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

/** What a row says from now on: the loadout it wears and, for a draft, the
 * saved one its picks began with. */
export const wearsNow = (
	creationId: mongoose.Types.ObjectId,
	savedId: mongoose.Types.ObjectId | null
) =>
	savedId
		? { $set: { creationId, savedId } }
		: { $set: { creationId }, $unset: { savedId: 1 } };

/** Wears one of the owner's loadouts, in place of the one its class had. */
export async function wearLoadout(
	record: Tf2CreationRecord,
	preset: number
): Promise<TfClass> {
	const tfClass = classOf(record);
	// Picked from the player's list: a saved loadout from now on.
	await Tf2CreationModel.updateOne(
		{ _id: record._id, listed: true },
		{ $set: { draft: false }, $unset: { listed: 1 } }
	);
	const former = await retryOnDuplicate(() =>
		Tf2ActiveLoadoutModel.findOneAndUpdate(
			{ class: tfClass, preset, userId: record.userId },
			wearsNow(record._id, null),
			{ returnDocument: "before", upsert: true }
		).lean()
	);
	await leaveDrafts(record.userId, former ? [former] : []);
	return tfClass;
}

/** The class wears the player's own Steam items again. */
export async function clearLoadout(
	userId: Id,
	tfClass: TfClass,
	preset: number
): Promise<void> {
	const former = await Tf2ActiveLoadoutModel.findOneAndDelete({
		class: tfClass,
		preset,
		userId,
	}).lean();
	await leaveDrafts(userId, former ? [former] : []);
}

/** Unsaved picks that a saved loadout has now (Save changes): their classes
 * wear the saved one itself. */
async function wearSaved(
	record: Tf2CreationRecord,
	tfClass: TfClass
): Promise<void> {
	const began = { savedId: record._id };
	await Tf2ActiveLoadoutModel.updateMany(
		{ ...began, class: { $ne: tfClass } },
		{ $unset: { savedId: 1 } }
	);
	const rows = await Tf2ActiveLoadoutModel.find(began).lean();
	if (rows.length === 0) {
		return;
	}
	const drafts = await Tf2CreationModel.find({
		_id: { $in: rows.map(({ creationId }) => creationId) },
		draft: true,
	}).lean();
	const same = new Set(
		drafts.flatMap((draft) =>
			sameItems(draft, record) ? [String(draft._id)] : []
		)
	);
	const saved = rows.filter(({ creationId }) => same.has(String(creationId)));
	// Only while the row still wears that draft.
	await Promise.all(
		saved.map(({ _id, creationId }) =>
			Tf2ActiveLoadoutModel.updateOne(
				{ _id, creationId },
				wearsNow(record._id, null)
			)
		)
	);
	await leaveDrafts(record.userId, saved);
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
	await wearSaved(record, tfClass);
}

/** With a deleted loadout, in its transaction. */
export async function loadoutRemoved(
	record: Tf2CreationRecord,
	session: mongoose.ClientSession
): Promise<void> {
	await Tf2ActiveLoadoutModel.deleteMany({ creationId: record._id }).session(
		session
	);
	await Tf2ActiveLoadoutModel.updateMany(
		{ savedId: record._id },
		{ $unset: { savedId: 1 } }
	).session(session);
}

// The loadout page's side of the worn loadouts (#1726): every item of a
// preset, and picks there, which are saved and worn at once. It is the same
// saved loadout the TF2 builder edits, so there is no second store.

import { presetLetter } from "@hype/contracts/loadout-presets";
import type { PresetLoadout } from "@hype/contracts/tf2-creations/active";
import type { TfClass } from "@hype/contracts/tf2-creations/common";
import {
	type Loadout,
	loadoutContract,
} from "@hype/contracts/tf2-creations/loadout";
import type { PresetChange } from "@hype/contracts/tf2-creations/preset-changes";
import { WEAPON_CLASSES } from "@hype/contracts/weapon-loadout";
import {
	Tf2ActiveLoadoutModel,
	Tf2CreationModel,
	type Tf2CreationRecord,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";
import type { ClientSession } from "mongoose";

import type { Owner } from "../../inventory/items";
import { setWeapon } from "../../inventory/loadout-weapons";
import { retryOnDuplicate } from "../../workshop/social-tx";
import { wornInPresets, wornLoadouts } from "./active";
import type { CreationService } from "./service";
import { withoutLostTaunts } from "./titan-taunts";

/** What the user wears on each class in a preset, with every item. */
export async function presetLoadouts(
	userId: string,
	preset: number
): Promise<PresetLoadout[]> {
	const worn = await wornLoadouts(userId, preset);
	const rows = worn.flatMap(({ class: tfClass, record }) => {
		// Checked when it was saved; one the rules no longer allow is not given
		// in game either.
		const payload = loadoutContract.payload.safeParse(record.payload);
		return payload.success
			? [
					{
						class: tfClass,
						name: record.name,
						payload: payload.data as Loadout["Payload"],
						slug: record.slug,
					},
				]
			: [];
	});
	const payloads = await withoutLostTaunts(
		userId,
		rows.map(({ payload }) => payload)
	);
	return rows.map((row, at) => ({
		...row,
		payload: payloads[at] ?? row.payload,
	}));
}

/** "Scout A": the loadout a first pick in preset A makes. */
function presetName(tfClass: TfClass, preset: number): string {
	const name = WEAPON_CLASSES.find(({ id }) => id === tfClass)?.name;
	return `${name ?? tfClass} ${presetLetter(preset)}`;
}

/** The loadouts, by id, that only one class of one preset wears. */
async function wornOnce(
	records: readonly Tf2CreationRecord[],
	session: ClientSession
): Promise<Set<string>> {
	const rows = await Tf2ActiveLoadoutModel.find(
		{ creationId: { $in: records.map((record) => record._id) } },
		{ creationId: 1 }
	)
		.session(session)
		.lean();
	const times = new Map<string, number>();
	for (const { creationId } of rows) {
		const id = String(creationId);
		times.set(id, (times.get(id) ?? 0) + 1);
	}
	return new Set([...times].flatMap(([id, n]) => (n === 1 ? [id] : [])));
}

/**
 * The saved loadout that holds each change from now on. A pick changes the
 * loadout itself only when nobody else sees it and no other preset wears it; a
 * shared one stays as it was shared. Taking off what was never on makes none.
 */
async function storeItems(
	service: CreationService,
	userId: string,
	changes: readonly PresetChange[],
	session: ClientSession
) {
	const presets = [...new Set(changes.map(({ preset }) => preset))];
	const worn = await wornInPresets(userId, presets, session);
	const once = await wornOnce(
		worn.map(({ record }) => record),
		session
	);
	const all = changes.map((change) => {
		const record = worn.find(
			(one) =>
				one.preset === change.preset && one.class === change.payload.class
		)?.record;
		const own =
			record?.visibility === "private" && once.has(String(record._id))
				? record._id
				: undefined;
		return { ...change, own, worn: record !== undefined };
	});
	const edits = all.flatMap(({ own, payload, preset }) =>
		own ? [{ creationId: own, payload, preset }] : []
	);
	if (edits.length > 0) {
		await Tf2CreationModel.bulkWrite(
			edits.map(({ creationId, payload }) => ({
				updateOne: {
					filter: { _id: creationId, userId },
					update: { $set: { payload } },
				},
			})),
			{ session }
		);
	}
	const news = all.filter(
		(change) => !change.own && (change.worn || change.payload.items.length > 0)
	);
	const added = await service.addPrivate(
		userId,
		news.map(({ payload, preset }) => ({
			name: presetName(payload.class, preset),
			payload,
		})),
		session
	);
	return [
		...edits,
		...news.flatMap(({ payload, preset }, at) => {
			const record = added[at];
			return record ? [{ creationId: record._id, payload, preset }] : [];
		}),
	];
}

/** The kept weapons the changes ask for, in their class slots. */
async function storeKept(
	owner: Owner,
	changes: readonly PresetChange[],
	session: ClientSession
): Promise<void> {
	const picks = changes.flatMap(({ kept = [], payload, preset }) => {
		const cls = WEAPON_CLASSES.find(({ id }) => id === payload.class);
		return cls
			? kept.map((pick) => ({ ...pick, classType: cls.classType, preset }))
			: [];
	});
	for (const { classType, inventoryId, preset, slot } of picks) {
		// biome-ignore lint/performance/noAwaitInLoops: a transaction runs one query at a time
		await setWeapon(owner, preset, classType, slot, inventoryId, session);
	}
}

/**
 * Saves the items of some classes in some presets and wears them: all of them
 * or, when one is refused, none.
 */
export async function savePresetLoadouts(
	service: CreationService,
	owner: Owner,
	asked: readonly PresetChange[]
): Promise<void> {
	const userId = String(owner.userId);
	const wanted = asked.map(({ payload }) => payload);
	await service.checkPayloads(wanted);
	const payloads = await withoutLostTaunts(userId, wanted);
	const changes = asked.map((change, at) => ({
		...change,
		payload: payloads[at] ?? change.payload,
	}));
	await retryOnDuplicate(() =>
		withTransaction(async (session) => {
			const stored = await storeItems(service, userId, changes, session);
			await storeKept(owner, changes, session);
			if (stored.length === 0) {
				return;
			}
			// The write the game servers are told of, also when only the items of a
			// worn loadout changed: it moves `updatedAt`.
			await Tf2ActiveLoadoutModel.bulkWrite(
				stored.map(({ creationId, payload, preset }) => ({
					updateOne: {
						filter: { class: payload.class, preset, userId },
						update: { $set: { creationId } },
						upsert: true,
					},
				})),
				{ session }
			);
		})
	);
}

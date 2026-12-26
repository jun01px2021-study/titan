// Wear on the loadout page (#2031): saved and shared loadouts go on classes of
// one preset, all of them or none. One of the player's own is worn itself; of
// someone else's, or of items from a link, they wear a private copy.

import type { TfClass } from "@hype/contracts/tf2-creations/common";
import {
	type Loadout,
	loadoutContract,
} from "@hype/contracts/tf2-creations/loadout";
import { keptWeaponSlot } from "@hype/contracts/tf2-creations/loadout-item";
import type { Wear } from "@hype/contracts/tf2-creations/wear";
import { LOADOUT_WEAPON_SLOTS } from "@hype/contracts/weapon-loadout";
import {
	type mongoose,
	Tf2ActiveLoadoutModel,
	Tf2CreationModel,
	type Tf2CreationRecord,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import type { Owner } from "../../inventory/items";
import { assertOwnPreset } from "../../inventory/presets/list";
import { retryOnDuplicate, SOCIAL_TX_RETRIES } from "../../workshop/social-tx";
import { classOf, wearsNow } from "./active";
import { className, leaveDrafts } from "./drafts";
import { Tf2CreationError } from "./errors";
import { type KeptPicks, storeKept } from "./preset-loadouts";
import type { CreationService, DraftInput } from "./service";
import { withoutLostTaunts } from "./titan-taunts";

type Id = mongoose.Types.ObjectId;

/** One class with what it is to wear: a copy to make, one of the player's own
 * loadouts, or neither for their Steam items. */
interface Dressed {
	class: TfClass;
	copy?: DraftInput;
	kept: KeptPicks["kept"];
	own?: Id;
	/** Only of an Undo: the saved loadout the unsaved picks began with. */
	savedId?: Id | null;
}

/** The kept weapons in the way of these items leave their slots. */
const freeSlots = (payload: Loadout["Payload"]): KeptPicks["kept"] =>
	LOADOUT_WEAPON_SLOTS.filter(({ slot }) =>
		payload.items.some(
			(item) => item.slot === keptWeaponSlot(payload.class, slot)
		)
	).map(({ slot }) => ({ inventoryId: null, slot }));

async function ownSaved(
	userId: string,
	slug: string | null
): Promise<Id | null> {
	const record =
		slug &&
		(await Tf2CreationModel.findOne(
			{ kind: loadoutContract.kind, slug, userId },
			{ _id: 1 }
		).lean());
	// Deleted since: the picks stay, with nothing to save changes to.
	return record ? record._id : null;
}

function payloadOf(record: Tf2CreationRecord): Loadout["Payload"] {
	const payload = loadoutContract.payload.safeParse(record.payload);
	if (!payload.success) {
		throw new Tf2CreationError(
			400,
			"LOADOUT_ITEMS_INVALID",
			"Some items of this loadout cannot be worn any more."
		);
	}
	return payload.data;
}

/** A copy keeps only the Titan taunts its new owner has. */
async function copyOf(
	userId: string,
	payload: Loadout["Payload"]
): Promise<Loadout["Payload"]> {
	const [mine = payload] = await withoutLostTaunts(userId, [payload]);
	return mine;
}

async function dressed(
	service: CreationService,
	userId: string,
	wear: Wear
): Promise<Dressed> {
	if ("payload" in wear) {
		const { kept, name, payload } = wear;
		service.checkName(name);
		return {
			class: payload.class,
			copy: {
				name: name ?? className(payload.class),
				payload: await copyOf(userId, payload),
			},
			kept: kept ?? freeSlots(payload),
		};
	}
	const { from, kept, slug } = wear;
	if (slug === null) {
		return { class: wear.class, kept };
	}
	const record = await service.loadReadable(slug, userId);
	if (classOf(record) !== wear.class) {
		throw new Tf2CreationError(
			409,
			"WRONG_CLASS",
			`This loadout is for the ${className(classOf(record))}.`
		);
	}
	const payload = payloadOf(record);
	const base = { class: wear.class, kept: kept ?? freeSlots(payload) };
	if (String(record.userId) !== userId) {
		return {
			...base,
			copy: {
				forkedFrom: record._id,
				name: record.name,
				payload: await copyOf(userId, payload),
			},
		};
	}
	return {
		...base,
		own: record._id,
		...(from !== undefined && { savedId: await ownSaved(userId, from) }),
	};
}

/** The player's own ones that go on: one from their list is a saved loadout
 * from now on, one an Undo puts back is a draft again. */
async function takeFromList(
	all: readonly Dressed[],
	session: mongoose.ClientSession
): Promise<void> {
	const ids = (undo: boolean) =>
		all.flatMap(({ own, savedId }) =>
			own && (savedId !== undefined) === undo ? [own] : []
		);
	await Tf2CreationModel.updateMany(
		{ _id: { $in: ids(false) }, listed: true },
		{ $set: { draft: false }, $unset: { listed: 1 } }
	).session(session);
	await Tf2CreationModel.updateMany(
		{ _id: { $in: ids(true) }, listed: true },
		{ $unset: { listed: 1 } }
	).session(session);
}

/** Puts loadouts on classes of a preset, in place of what they had. */
export async function wearOnPreset(
	service: CreationService,
	owner: Owner,
	preset: number,
	wears: readonly Wear[]
): Promise<void> {
	const userId = String(owner.userId);
	const all = await Promise.all(
		wears.map((wear) => dressed(service, userId, wear))
	);
	const copies = all.flatMap((one) =>
		one.copy ? [{ class: one.class, input: one.copy }] : []
	);
	await service.checkPayloads(copies.map(({ input }) => input.payload));
	const rows = {
		class: { $in: all.map((one) => one.class) },
		preset,
		userId,
	};
	await retryOnDuplicate(() =>
		withTransaction(
			async (session) => {
				await assertOwnPreset(userId, preset, session);
				const former = await Tf2ActiveLoadoutModel.find(rows)
					.session(session)
					.lean();
				const made = await service.addDrafts(
					userId,
					copies.map(({ input }) => input),
					session
				);
				const madeFor = new Map(
					copies.map((copy, at) => [copy.class, made[at]?._id])
				);
				await Tf2ActiveLoadoutModel.bulkWrite(
					all.map((one) => {
						const filter = { class: one.class, preset, userId };
						const creationId = one.own ?? madeFor.get(one.class);
						return creationId
							? {
									updateOne: {
										filter,
										update: wearsNow(creationId, one.savedId ?? null),
										upsert: true,
									},
								}
							: { deleteOne: { filter } };
					}),
					{ session }
				);
				await takeFromList(all, session);
				await leaveDrafts(userId, former, session);
				await storeKept(
					owner,
					all.map((one) => ({ class: one.class, kept: one.kept, preset })),
					session
				);
			},
			{ maxRetries: SOCIAL_TX_RETRIES }
		)
	);
}

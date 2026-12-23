// The one-time job `switch-items-on` (#530): eight shop items were made while
// a new item started with its three trade switches off, and nobody turned
// them on. Now that the switches are enforced (market/tradable.ts), these
// eight get them on. The owner approved this list; nothing else is touched.
//
// Everything is one transaction with the marker in it: the job finishes once
// or not at all, so a switch the owner turns off afterwards stays off.
import { mongoose, StoreItemModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { type CopiesHeld, invalidateItemCaches, recordChange } from "./audit";
import { copiesInPlay } from "./copies";
import { automaticActor } from "./workshop-backfill";

/** `data_migrations` marker of the job. */
export const SWITCH_ITEMS_ON_ID = "item-switches-on-530";

export const SWITCH_ITEMS_ON_REASON = "Switches start on, #530";

const SWITCHES = ["isGiftable", "isMarketable", "isTradable"] as const;

/** The items, by their stored name and type. */
export const SWITCH_ON_ITEMS: readonly { name: string; type: string }[] = [
	{ name: "Lego IG-88", type: "Death Cry" },
	{
		name: "Dispenser Music: Rhythm Heaven Fever - Karate Man 2 (JP)",
		type: "Dispenser Theme",
	},
	{ name: "pepega", type: "Emote" },
	{ name: "Medic Call: AUUUUUGH", type: "Medic Cry" },
	{ name: "#42e0ffJ#70ffcfu#00ffaan", type: "Name Tag" },
	{ name: "*The Larper", type: "Name Tag" },
	{ name: "Prin#c24b50✘#ffffffe", type: "Name Tag" },
	{ name: "✘", type: "Name Tag" },
];

export interface SwitchItemsOnReport {
	/** Names of the items whose switches were turned on. */
	changed: string[];
	/** False without a staff account to name: the next run tries again. */
	done: boolean;
	/** Items left as they are, and why. */
	skipped: { name: string; why: string }[];
}

/** Why an item of the list is left alone, or null. */
function skipReason(item: {
	isGiftable?: boolean | null;
	isMarketable?: boolean | null;
	isTradable?: boolean | null;
	price?: number | null;
	retiredAt?: Date | null;
}): string | null {
	if (item.retiredAt) {
		return "retired";
	}
	if (!((item.price ?? 0) > 0)) {
		return "not in the shop";
	}
	return SWITCHES.every((key) => item[key] === false)
		? null
		: "a switch is on already";
}

/** Copies players hold of each listed item (for the history, not a lock). */
async function copiesHeld(): Promise<Map<string, CopiesHeld>> {
	const items = await StoreItemModel.find(
		{ $or: [...SWITCH_ON_ITEMS] },
		{ _id: 1 }
	).lean();
	return new Map(
		await Promise.all(
			items.map(
				async ({ _id }) =>
					[
						String(_id),
						await copiesInPlay(_id as mongoose.Types.ObjectId),
					] as const
			)
		)
	);
}

/**
 * Turns the three switches of the listed items on, once: a marker in
 * `data_migrations`. An item that is not there, is there twice under one name
 * and type, is retired or free, or has a switch on, is left alone and
 * reported. Null: the marker says it is done.
 */
export async function switchItemsOnOnce(): Promise<SwitchItemsOnReport | null> {
	const markers = mongoose.connection.collection<{
		_id: string;
		at: Date;
		changed: number;
	}>("data_migrations");
	if (await markers.findOne({ _id: SWITCH_ITEMS_ON_ID })) {
		return null;
	}
	const actor = await automaticActor("Item switches (automatic)");
	if (!actor) {
		return { changed: [], done: false, skipped: [] };
	}
	const held = await copiesHeld();
	const report = await withTransaction(async (session) => {
		const changed: string[] = [];
		const skipped: SwitchItemsOnReport["skipped"] = [];
		for (const { name, type } of SWITCH_ON_ITEMS) {
			// biome-ignore lint/performance/noAwaitInLoops: eight items in one transaction, in order
			const docs = await StoreItemModel.find({ name, type }).session(session);
			const [doc] = docs;
			if (!doc || docs.length > 1) {
				skipped.push({
					name,
					why: doc ? `${docs.length} items have this name` : "not found",
				});
				continue;
			}
			const why = skipReason(doc);
			if (why) {
				skipped.push({ name, why });
				continue;
			}
			doc.set({ isGiftable: true, isMarketable: true, isTradable: true });
			// save(), as the Item Editor does: it moves the catalog revision.
			await doc.save({ session });
			await recordChange(session, actor, {
				action: "edit",
				changes: SWITCHES.map((field) => ({
					after: true,
					before: false,
					field,
				})),
				item: { _id: doc._id, name: doc.name, quality: doc.quality },
				owned: held.get(String(doc._id)) ?? { copies: 0, players: 0 },
				reason: SWITCH_ITEMS_ON_REASON,
			});
			changed.push(name);
		}
		await markers.insertOne(
			{ _id: SWITCH_ITEMS_ON_ID, at: new Date(), changed: changed.length },
			{ session }
		);
		return { changed, done: true, skipped };
	});
	if (report.changed.length > 0) {
		invalidateItemCaches();
	}
	return report;
}

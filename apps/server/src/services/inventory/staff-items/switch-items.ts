// One-time changes of the three trade switches of a fixed list of shop items
// (market/tradable.ts reads the switches). Each list is one `SwitchPlan`.
//
// Everything is one transaction with the marker in it: a plan finishes once
// or not at all, so a switch the owner sets afterwards stays as they set it.
import { mongoose, StoreItemModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { type CopiesHeld, invalidateItemCaches, recordChange } from "./audit";
import { copiesInPlayByItem } from "./copies";
import { automaticActor } from "./workshop-backfill";

const SWITCHES = ["isGiftable", "isMarketable", "isTradable"] as const;

type Switches = Partial<Record<(typeof SWITCHES)[number], boolean>>;

export const ALL_ON = {
	isGiftable: true,
	isMarketable: true,
	isTradable: true,
} as const satisfies Switches;

export const ALL_OFF = {
	isGiftable: false,
	isMarketable: false,
	isTradable: false,
} as const satisfies Switches;

export interface SwitchPlanItem {
	/** The one item, when its name is not enough to find it. */
	id?: string;
	name: string;
	/** The switches that change; each must be the other way round now. */
	set: Switches;
	type: string;
}

export interface SwitchPlan {
	/** `data_migrations` marker. */
	id: string;
	items: readonly SwitchPlanItem[];
	/** For the item history. */
	reason: string;
}

export interface SwitchItemsReport {
	/** Names of the items whose switches were changed. */
	changed: string[];
	/** False without a staff account to name: the next run tries again. */
	done: boolean;
	/** Items left as they are, and why. */
	skipped: { name: string; why: string }[];
}

const filterOf = ({ id, name, type }: SwitchPlanItem) =>
	id ? { _id: new mongoose.Types.ObjectId(id), type } : { name, type };

const changesOf = (set: Switches) =>
	SWITCHES.flatMap((field) => {
		const after = set[field];
		return after === undefined ? [] : [{ after, before: !after, field }];
	});

/** Why an item of the list is left alone, or null. */
function skipReason(
	item: {
		isGiftable?: boolean | null;
		isMarketable?: boolean | null;
		isTradable?: boolean | null;
		price?: number | null;
		retiredAt?: Date | null;
	},
	set: Switches
): string | null {
	if (item.retiredAt) {
		return "retired";
	}
	const changes = changesOf(set);
	if (changes.some((change) => change.after) && !((item.price ?? 0) > 0)) {
		return "not in the shop";
	}
	// A switch that is not set counts as on.
	const wrong = changes.find(
		({ before, field }) => (item[field] !== false) !== before
	);
	return wrong ? `a switch is ${wrong.after ? "on" : "off"} already` : null;
}

/** Copies players hold of each listed item (for the history, not a lock). */
async function copiesHeld(plan: SwitchPlan): Promise<Map<string, CopiesHeld>> {
	const items = await StoreItemModel.find(
		{ $or: plan.items.map(filterOf) },
		{ _id: 1 }
	).lean();
	return copiesInPlayByItem(
		items.map(({ _id }) => _id as mongoose.Types.ObjectId)
	);
}

/**
 * Changes the switches of a plan, once: a marker in `data_migrations`. An item
 * that is not there, is there twice, is retired, is turned on without a price,
 * or has a switch set already is left alone and reported. Null: the marker
 * says it is done.
 */
export async function switchItemsOnce(
	plan: SwitchPlan
): Promise<SwitchItemsReport | null> {
	const markers = mongoose.connection.collection<{
		_id: string;
		at: Date;
		changed: number;
	}>("data_migrations");
	if (await markers.findOne({ _id: plan.id })) {
		return null;
	}
	const actor = await automaticActor("Item switches (automatic)");
	if (!actor) {
		return { changed: [], done: false, skipped: [] };
	}
	const held = await copiesHeld(plan);
	const report = await withTransaction(async (session) => {
		const changed: string[] = [];
		const skipped: SwitchItemsReport["skipped"] = [];
		for (const item of plan.items) {
			const { name, set } = item;
			// biome-ignore lint/performance/noAwaitInLoops: a few items in one transaction, in order
			const docs = await StoreItemModel.find(filterOf(item)).session(session);
			const [doc] = docs;
			if (!doc || docs.length > 1) {
				skipped.push({
					name,
					why: doc ? `${docs.length} items have this name` : "not found",
				});
				continue;
			}
			const why = skipReason(doc, set);
			if (why) {
				skipped.push({ name, why });
				continue;
			}
			doc.set(set);
			// save(), as the Item Editor does: it moves the catalog revision.
			await doc.save({ session });
			await recordChange(session, actor, {
				action: "edit",
				changes: changesOf(set),
				item: { _id: doc._id, name: doc.name, quality: doc.quality },
				owned: held.get(String(doc._id)) ?? { copies: 0, players: 0 },
				reason: plan.reason,
			});
			changed.push(name);
		}
		await markers.insertOne(
			{ _id: plan.id, at: new Date(), changed: changed.length },
			{ session }
		);
		return { changed, done: true, skipped };
	});
	if (report.changed.length > 0) {
		invalidateItemCaches();
	}
	return report;
}

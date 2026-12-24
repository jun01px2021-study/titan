// Accepted Workshop items whose shop picture came from the submission (its
// Workshop thumbnail, or its item picture on a kind that is drawn), or that
// have no picture, get the one an accept gives them now (#1364): the drawn art
// of their kind (a name tag, a sound, a dye, music), none for a text item
// (drawn from its function), or, for every other kind, the submission's own
// item picture. The thumbnail stays on the Workshop page only. An item is
// found through the history row its accept wrote (item_changes.submissionId),
// or, for one made by hand, by its submission's name and type. A picture
// staff set by hand is left alone. One that cannot be made is counted in
// `failed` for the `workshop-item-images` job (jobs/pkg-workshop.ts) to
// alert on. Safe to run again: a fixed item no longer matches.
import { acceptedItemImage } from "@hype/contracts/workshop-item-image";
import {
	type mongoose,
	StoreItemChangeModel,
	StoreItemModel,
	WorkshopSubmissionModel,
} from "@hype/db";

import { invalidateItemCaches } from "./audit";

type Id = mongoose.Types.ObjectId;

interface SubmissionRow {
	_id: Id;
	itemImage?: string | null;
	itemName?: string | null;
	itemType?: string | null;
	thumbnail?: string | null;
	title?: string | null;
}

interface ItemRow {
	_id: Id;
	function?: string | null;
	image?: string | null;
	name?: string | null;
	type?: string | null;
}

export interface WorkshopImageFailure {
	itemId: string;
	name: string;
	problem: string;
	submissionId: string;
}

export interface WorkshopImageCounts {
	/** Store items made from accepted item submissions. */
	checked: number;
	/** The thumbnail or no picture, and none can be made: staff must add one. */
	failed: WorkshopImageFailure[];
	/** Given their generated picture by this run. */
	updated: number;
}

const clean = (value?: string | null) => (value ?? "").trim();

/** Items one alert names; the rest are counted. */
const NAMED_MAX = 10;

/** What the alert tells staff: which items, and what each is missing. */
export function imageFailureText(failed: WorkshopImageFailure[]): string {
	const lines = failed
		.slice(0, NAMED_MAX)
		.map((row) => `- ${row.name} (${row.itemId}): ${row.problem}`);
	if (failed.length > NAMED_MAX) {
		lines.push(`- and ${failed.length - NAMED_MAX} more`);
	}
	return [
		"Accepted workshop items have no item picture and none can be made for them: add one in the Item Editor.",
		...lines,
	].join("\n");
}

/** The store item each accepted item submission became. */
async function itemsOfSubmissions(
	subs: SubmissionRow[]
): Promise<{ item: ItemRow; sub: SubmissionRow }[]> {
	const byId = new Map(subs.map((sub) => [String(sub._id), sub]));
	const links = await StoreItemChangeModel.find(
		{ submissionId: { $in: subs.map((sub) => sub._id) } },
		{ itemId: 1, submissionId: 1 }
	).lean<{ itemId: Id; submissionId: Id }[]>();
	const linked = new Map(
		links.map((row) => [String(row.itemId), String(row.submissionId)])
	);
	const linkedSubs = new Set(linked.values());
	const unlinked = subs.filter((sub) => !linkedSubs.has(String(sub._id)));
	const names = unlinked.map((sub) => clean(sub.itemName) || clean(sub.title));
	const items = await StoreItemModel.find(
		{ $or: [{ _id: { $in: [...linked.keys()] } }, { name: { $in: names } }] },
		{ function: 1, image: 1, name: 1, type: 1 }
	).lean<ItemRow[]>();
	const pairs: { item: ItemRow; sub: SubmissionRow }[] = [];
	for (const item of items) {
		const subId = linked.get(String(item._id));
		const sub = subId
			? byId.get(subId)
			: unlinked.find(
					(row) =>
						(clean(row.itemName) || clean(row.title)) === clean(item.name) &&
						clean(row.itemType) === clean(item.type)
				);
		if (sub) {
			pairs.push({ item, sub });
		}
	}
	return pairs;
}

export async function regenerateWorkshopItemImages(): Promise<WorkshopImageCounts> {
	const subs = await WorkshopSubmissionModel.find(
		{ deleted: { $ne: true }, result: "accepted", type: "Item" },
		{ itemImage: 1, itemName: 1, itemType: 1, thumbnail: 1, title: 1 }
	).lean<SubmissionRow[]>();
	const counts: WorkshopImageCounts = { checked: 0, failed: [], updated: 0 };
	if (subs.length === 0) {
		return counts;
	}
	for (const { item, sub } of await itemsOfSubmissions(subs)) {
		counts.checked += 1;
		const current = item.image ?? "";
		const picture = acceptedItemImage(
			clean(item.type),
			current,
			sub,
			item.function
		);
		if (picture.image === null) {
			counts.failed.push({
				itemId: String(item._id),
				name: clean(item.name),
				problem: picture.problem,
				submissionId: String(sub._id),
			});
			continue;
		}
		if (picture.image === current) {
			continue;
		}
		// biome-ignore lint/performance/noAwaitInLoops: a handful of items, one write each
		const res = await StoreItemModel.updateOne(
			{ _id: item._id, image: item.image },
			{ $set: { image: picture.image } }
		);
		counts.updated += res.modifiedCount;
	}
	if (counts.updated > 0) {
		invalidateItemCaches();
	}
	return counts;
}

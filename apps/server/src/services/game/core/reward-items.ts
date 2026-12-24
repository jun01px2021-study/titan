// Which shop item an `item` reward of the kernel (./rewards.ts) names.
import { StoreItemModel } from "@hype/db";
import { isObjectIdString } from "@hype/db/lib/text";

import { GameRejection } from "./errors";
import type { EventCtx } from "./registry";
import type { ObjectId } from "./types";

const LEGACY_ID_RE = /^\d{1,10}$/;

function itemFilter(ref: string): Record<string, unknown> {
	if (isObjectIdString(ref)) {
		return { _id: ref };
	}
	if (LEGACY_ID_RE.test(ref)) {
		return { legacyId: Number(ref) };
	}
	throw new GameRejection("INVALID_ITEM", `Invalid itemRef ${ref}`);
}

/** The StoreItem id of `ref`: an `_id` (24 hex) or a legacy id (digits). */
export async function resolveItem(
	ref: string,
	ctx: EventCtx
): Promise<ObjectId> {
	const filter = itemFilter(ref);
	const item = await StoreItemModel.findOne(filter, null, {
		session: ctx.session,
	})
		.select("_id")
		.lean();
	if (!item) {
		throw new GameRejection("ITEM_NOT_FOUND", `Unknown item ${ref}`);
	}
	return item._id as ObjectId;
}

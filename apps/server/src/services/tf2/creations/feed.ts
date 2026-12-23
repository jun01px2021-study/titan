// What the activity feed says about TF2 loadouts (#755): one that everyone may
// see is news, and one that is private again or gone leaves its post. The
// other creations (crosshairs, HUD colours) are not posted. These writes come
// after the player's own save and never fail it.
import { loadoutContract } from "@hype/contracts/tf2-creations/loadout";
import type { Tf2CreationRecord } from "@hype/db";

import { logEvent } from "../../../lib/request-log";
import {
	renameThing,
	shareThings,
	withdrawThing,
} from "../../social/moment-events-site";

const KIND = "loadout_shared";

/** A creation was `before` and is `after` now; null where there is none. */
export async function tellFeed(
	before: Tf2CreationRecord | null,
	after: Tf2CreationRecord | null
): Promise<void> {
	const record = after ?? before;
	if (record?.kind !== loadoutContract.kind) {
		return;
	}
	const { name, slug: id, userId } = record;
	const wasPublic = before?.visibility === "public";
	const isPublic = after?.visibility === "public";
	try {
		if (isPublic && !wasPublic) {
			await shareThings(KIND, userId, [{ id, name }]);
		} else if (wasPublic && !isPublic) {
			await withdrawThing(KIND, userId, id);
		} else if (isPublic && before?.name !== name) {
			await renameThing(KIND, userId, { id, name });
		}
	} catch (error) {
		logEvent("error", { action: "tf2.loadout_feed", slug: id }, error);
	}
}

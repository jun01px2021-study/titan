// The one-time job `starter-blueprints` (#1895): crafting a kit took weapons
// only, and takes a blueprint too now. So that nobody who could craft one is
// stuck, every player with a custom weapon gets one Weapon Repair Kit
// blueprint. The kits they made stay theirs.
import {
	BLUEPRINT_ITEMS,
	STARTER_BLUEPRINT,
} from "@hype/contracts/blueprint-items";
import {
	InventoryItemModel,
	mongoose,
	ProfileModel,
	StoreItemModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { itemRefs, recordFound } from "../inventory/found";
import { grantItems } from "../inventory/items";
import { CRAFT_SOURCES } from "./inventory";

/** `data_migrations` marker of the job; `<marker>:<userId>` is one player's. */
export const STARTER_BLUEPRINTS_ID = "starter-blueprints-1895";

type ObjectId = mongoose.Types.ObjectId;

export interface StarterReport {
	/** Blueprints given by this run. */
	given: number;
	/** Players with a custom weapon. */
	players: number;
}

const markers = () =>
	mongoose.connection.collection<
		{ _id: string; at: Date } & Partial<StarterReport>
	>("data_migrations");

/** One blueprint for one player, with their marker, or neither. */
async function giveOne(
	userId: ObjectId,
	item: { _id: ObjectId; name: string }
): Promise<boolean> {
	const marker = `${STARTER_BLUEPRINTS_ID}:${userId}`;
	const profile = await ProfileModel.findOne({ userId }, { steamId: 1 }).lean<{
		steamId: string;
	}>();
	if (!profile || (await markers().findOne({ _id: marker }))) {
		return false;
	}
	const owner = { steamId: profile.steamId, userId };
	await withTransaction(async (session) => {
		// Two runs at once: the second one can not add the same marker.
		await markers().insertOne({ _id: marker, at: new Date() }, { session });
		const ids = await grantItems(owner, item._id, 1, session, {
			cause: {
				activity: "starter-blueprint",
				// Hundreds at once would push every real drop off the feed.
				feed: false,
				origin: "reward",
			},
		});
		await recordFound(
			{
				earned: { kind: "starter-blueprint" },
				method: "reward",
				notice: () => ({
					href: `/blueprints/${STARTER_BLUEPRINT}`,
					message: `Crafting a kit takes a blueprint now. Here is a ${item.name} for your custom weapons.`,
					title: "A blueprint for you",
					type: "items.found",
				}),
				recipients: [{ ...owner, refs: itemRefs(ids, item._id) }],
			},
			session
		);
	});
	return true;
}

/**
 * Gives the blueprints, once: a marker in `data_migrations`, written last. A
 * run that stops half way goes on with the players who have none yet. Null:
 * the marker says it is done, or the blueprint is not in the catalog yet.
 */
export async function giveStarterBlueprintsOnce(): Promise<StarterReport | null> {
	if (await markers().findOne({ _id: STARTER_BLUEPRINTS_ID })) {
		return null;
	}
	const def = BLUEPRINT_ITEMS.find(({ id }) => id === STARTER_BLUEPRINT);
	const item = await StoreItemModel.findOne(
		{ legacyId: def?.legacyId },
		{ name: 1 }
	).lean<{ _id: ObjectId; name: string }>();
	if (!(def && item)) {
		return null;
	}
	const owners: ObjectId[] = await InventoryItemModel.distinct("userId", {
		"weapon.source": { $in: CRAFT_SOURCES },
	});
	let given = 0;
	for (const userId of owners) {
		// biome-ignore lint/performance/noAwaitInLoops: one small transaction per player
		if (await giveOne(userId, item)) {
			given += 1;
		}
	}
	const report: StarterReport = { given, players: owners.length };
	await markers().updateOne(
		{ _id: STARTER_BLUEPRINTS_ID },
		{ $setOnInsert: { ...report, at: new Date() } },
		{ upsert: true }
	);
	return report;
}

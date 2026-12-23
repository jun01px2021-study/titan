// `items.head.keep` (#883): a player walked over the head a destroyed MvM
// robot left on the ground (titan-mvm). The head becomes a real inventory copy
// the way a kept weapon does (./weapons):
// - the definition is one StoreItem per robot class and size, found by its
//   `weaponKey` `head:<size>:<classType>` (`head:buster`) and made on the
//   first keep (type ROBOT_HEAD_ITEM_TYPE); it can be traded, listed and
//   given (#1718);
// - it is a game drop: item history and drops feed with origin `drop`, and
//   one found-items entry (method `drop`) in the event transaction.
import type { ItemQuality } from "@hype/contracts/items";
import { StoreItemModel } from "@hype/db";
import {
	itemsHeadKeep,
	ROBOT_HEAD_ITEM_TYPE,
	type RobotHead,
	type RobotHeadSize,
} from "@hype/game-contract";

import { itemRefs } from "../../inventory/found";
import { createCopies } from "../../inventory/item-gateway";
import { invalidateItemCaches } from "../../inventory/staff-items/audit";
import { addGameFound, type GameFound, recordGameFound } from "../core/found";
import { causeServer } from "../core/item-cause";
import { registerEvent } from "../core/registry";
import type { ClientSession, ObjectId } from "../core/types";
import { ownerOf } from "./common";

/** Rarity of a head by the robot it came from. */
const HEAD_QUALITY: Readonly<Record<RobotHeadSize, ItemQuality>> = {
	boss: "Legendary",
	buster: "Rare",
	giant: "Epic",
	robot: "Uncommon",
};

/** TFClassType 1..9. */
const CLASS_NAMES = [
	"",
	"Scout",
	"Sniper",
	"Soldier",
	"Demoman",
	"Medic",
	"Heavy",
	"Pyro",
	"Spy",
	"Engineer",
] as const;

const SIZE_PREFIX: Readonly<Record<RobotHeadSize, string>> = {
	boss: "Boss ",
	buster: "",
	giant: "Giant ",
	robot: "",
};

/** The trophy plaque the bounty heads use (#52). */
const HEAD_IMAGE = "art/items/bounty-head.webp";

/** The definition key of a head. Every Sentry Buster has the same head. */
const robotHeadKey = (head: RobotHead): string =>
	head.size === "buster"
		? "head:buster"
		: `head:${head.size}:${head.classType}`;

/** "Giant Soldier": the robot a head came from. */
const robotName = (head: RobotHead): string =>
	head.size === "buster"
		? "Sentry Buster"
		: `${SIZE_PREFIX[head.size]}${CLASS_NAMES[head.classType] ?? ""} Robot`;

interface HeadDef {
	_id: ObjectId;
	name: string;
	quality: string;
}

const DEF_FIELDS = { _id: 1, name: 1, quality: 1 };

/**
 * The definition of a head, made on its first keep, in the event transaction.
 * Two first keeps racing on the unique key conflict as transactions: the loser
 * re-runs and finds the winner's definition.
 */
async function ensureHeadDef(
	head: RobotHead,
	session: ClientSession
): Promise<HeadDef> {
	const key = robotHeadKey(head);
	const existing = await StoreItemModel.findOne(
		// `$type` as in the partial unique index, so the query can use it.
		{ weaponKey: { $eq: key, $type: "string" } },
		DEF_FIELDS,
		{ session }
	).lean<HeadDef>();
	if (existing) {
		return existing;
	}
	const robot = robotName(head);
	const [doc] = await StoreItemModel.create(
		[
			{
				description: `The head of a ${robot}, taken from its wreck in Mann vs. Machine.`,
				image: HEAD_IMAGE,
				isGiftable: true,
				isMarketable: true,
				isTradable: true,
				name: `${robot} Head`,
				price: 0,
				quality: HEAD_QUALITY[head.size],
				type: ROBOT_HEAD_ITEM_TYPE,
				weaponKey: key,
			},
		],
		{ session }
	);
	if (!doc) {
		throw new Error(`robot head definition ${key} was not created`);
	}
	invalidateItemCaches();
	return { _id: doc._id, name: doc.name, quality: doc.quality };
}

export function registerHeadEvents(): void {
	registerEvent(itemsHeadKeep, async (ctx, payload, session) => {
		const owner = ownerOf(ctx);
		const def = await ensureHeadDef(payload, session);
		const [ids] = await createCopies(
			[{ itemId: def._id, owner, quantity: 1 }],
			{
				activity: `robot-head-${payload.size}`,
				origin: "drop",
				ref: { id: ctx.gameEventId, type: "GameEvent" },
				server: await causeServer(ctx),
			},
			session
		);
		const inventoryId = ids?.[0];
		if (!inventoryId) {
			return ctx.reject("INTERNAL", "Robot head copy was not created");
		}
		ctx.budget("itemsOut", 1);
		const found: GameFound[] = [];
		addGameFound(found, { method: "drop" }, itemRefs([inventoryId], def._id));
		await recordGameFound(ctx, owner, found);
		ctx.touch(owner.steamId, "inventory");
		ctx.audit({
			inventoryId: String(inventoryId),
			robotHead: robotHeadKey(payload),
		});
		return {
			inventoryId: String(inventoryId),
			name: def.name,
			quality: def.quality,
		};
	});
}

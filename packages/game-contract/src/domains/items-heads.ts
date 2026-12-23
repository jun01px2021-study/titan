// Domain contract: items, heads taken from MvM robots (#883; owned by the
// items domain, ARCHITECTURE.md §15.2).
//
// A robot destroyed in Mann vs. Machine can leave its head on the ground
// (titan-mvm). The defender who walks over it keeps it: the plugin sends
// `items.head.keep` with the robot's class and size and the server adds a real
// inventory copy. The catalog definition is one StoreItem per class and size
// ("Giant Soldier Robot Head"), type `ROBOT_HEAD_ITEM_TYPE`, found by
// `weaponKey` `head:<size>:<classType>` (`head:buster` for a Sentry Buster).
//
// After changing this file run `bun run game:gen-sp` and `bun run game:gen-docs`.
import { z } from "zod";

import { defineEvent } from "../registry";

/** What the head came from. */
export const ROBOT_HEAD_SIZES = ["robot", "giant", "boss", "buster"] as const;
export type RobotHeadSize = (typeof ROBOT_HEAD_SIZES)[number];

/** StoreItem `type` of every robot head definition. */
export const ROBOT_HEAD_ITEM_TYPE = "Robot Head";

/** A robot's head, as the plugin saw the robot. */
export const RobotHead = z.object({
	/** TF2 class (TFClassType): 1 Scout, 2 Sniper, 3 Soldier, 4 Demoman, 5 Medic, 6 Heavy, 7 Pyro, 8 Spy, 9 Engineer. */
	classType: z.number().int().min(1).max(9),
	size: z.enum(ROBOT_HEAD_SIZES),
});
export type RobotHead = z.infer<typeof RobotHead>;

export const itemsHeadKeep = defineEvent({
	class: "value",
	description:
		"A player walked over the head a destroyed MvM robot left on the ground (titan-mvm): add it to their Titan inventory as a real copy. The definition is the StoreItem of `weaponKey` `head:<size>:<classType>` or `head:buster` (type `Robot Head`, created on first keep), and the found-items inbox shows the copy once. Returns the new inventory row and the name and rarity for the chat line.",
	domain: "items",
	emitters: ["titan-mvm"],
	limits: { perPlayerPerMinute: 6 },
	payload: RobotHead.strict(),
	result: z.object({
		inventoryId: z.string(),
		name: z.string(),
		/** Rarity (`ITEM_RARITY_ORDER`). */
		quality: z.string(),
	}),
	type: "items.head.keep",
});

// The Weapon Repair Kit (#1658): use one up on one of your worn custom weapons.
// The service rolls and decides everything; the answer has the weapon as it is
// now, what came out and its durability before and after.
import { itemDefSchema } from "@hype/contracts/inventory-schemas";
import { REPAIR_OUTCOMES } from "@hype/contracts/weapon-kits";
import { weaponWearSchema } from "@hype/contracts/weapon-wear";
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, objectId, requireUser, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { repairWeapon } from "../../services/inventory/weapon-repair";
import { idParam, itemActionLimit, me } from "./shared";
import { toolAnswer } from "./tool-answer";

const repairView = z.object({
	item: itemDefSchema.extend({
		count: z.number(),
		favourite: z.boolean(),
		id: z.string(),
	}),
	message: z.string(),
	repair: z.object({
		after: weaponWearSchema,
		before: weaponWearSchema,
		outcome: z.enum(REPAIR_OUTCOMES),
	}),
});

export const weaponRepairRoutes = new Hono<AppEnv>().post(
	"/items/:id/repair",
	describe({
		description:
			"Spends one of your Weapon Repair Kits (`toolId`) on one of your worn custom weapons. The server rolls the outcome: `masterwork` fills it to 100%, `success` and `poor` give a part of the full durability back, and `failed` changes nothing. The kit is spent each time; a repair never damages the weapon. Not for a weapon at full durability, a broken one or one that never wears (a Legend's).",
		errors: [
			{ code: "ITEM_NOT_FOUND", status: 404 },
			{ code: "NOT_A_WEAPON_KIT", status: 400 },
			{ code: "NOT_REPAIRABLE", status: 409 },
			{ code: "FULL_DURABILITY", status: 409 },
			{ code: "ITEM_BROKEN", status: 409 },
			{ code: "ITEM_WRAPPED", status: 409 },
			{ code: "ITEM_GONE", status: 409 },
		],
		response: repairView,
		summary: "Repair a custom weapon with a Weapon Repair Kit",
		tags: ["inventory"],
	}),
	requireUser,
	itemActionLimit,
	idempotent(),
	validate("param", idParam),
	validate("json", z.object({ toolId: objectId })),
	async (c) => {
		const { after, before, itemId, message, outcome } = await repairWeapon({
			...me(c),
			itemId: c.req.valid("param").id,
			toolId: c.req.valid("json").toolId,
		});
		const answer = await toolAnswer(c, { itemId, message, title: false });
		return c.json({ ...answer, repair: { after, before, outcome } });
	}
);

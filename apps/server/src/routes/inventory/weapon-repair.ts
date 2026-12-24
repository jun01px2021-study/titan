// The weapon kits: use one up on one of your custom weapons, a Weapon Repair Kit
// (#1658) on a worn one, a Weapon Reinforcement Kit (#1844) on one at full
// durability. The service rolls and decides everything; the answer has the
// weapon as it is now and its durability before and after.
import { itemDefSchema } from "@hype/contracts/inventory-schemas";
import { REPAIR_OUTCOMES } from "@hype/contracts/weapon-kits";
import { weaponWearSchema } from "@hype/contracts/weapon-wear-schema";
import { Hono } from "hono";
import { z } from "zod";

import { type AppEnv, objectId, requireUser, validate } from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe, type RouteError } from "../../lib/route-meta";
import { reinforceWeapon } from "../../services/inventory/weapon-reinforce";
import { repairWeapon } from "../../services/inventory/weapon-repair";
import { idParam, itemActionLimit, me } from "./shared";
import { toolAnswer } from "./tool-answer";

const answerView = z.object({
	item: itemDefSchema.extend({
		count: z.number(),
		favourite: z.boolean(),
		id: z.string(),
	}),
	message: z.string(),
});
const durability = { after: weaponWearSchema, before: weaponWearSchema };

const repairView = answerView.extend({
	repair: z.object({ ...durability, outcome: z.enum(REPAIR_OUTCOMES) }),
});
const reinforceView = answerView.extend({
	reinforcement: z.object(durability),
});

/** What every kit refuses. */
const KIT_ERRORS: RouteError[] = [
	{ code: "ITEM_NOT_FOUND", status: 404 },
	{ code: "NOT_A_WEAPON_KIT", status: 400 },
	{ code: "NOT_REPAIRABLE", status: 409 },
	{ code: "ITEM_BROKEN", status: 409 },
	{ code: "ITEM_WRAPPED", status: 409 },
	{ code: "ITEM_GONE", status: 409 },
];

const toolBody = z.object({ toolId: objectId });

export const weaponRepairRoutes = new Hono<AppEnv>()
	.post(
		"/items/:id/repair",
		describe({
			description:
				"Spends one of your Weapon Repair Kits (`toolId`) on one of your worn custom weapons. The server rolls the outcome: `masterwork` fills it to 100%, `success` and `poor` give a part of the full durability back, and `failed` changes nothing. The kit is spent each time; a repair never damages the weapon. Not for a weapon at full durability, a broken one or one that never wears (a Legend's).",
			errors: [...KIT_ERRORS, { code: "FULL_DURABILITY", status: 409 }],
			response: repairView,
			summary: "Repair a custom weapon with a Weapon Repair Kit",
			tags: ["inventory"],
		}),
		requireUser,
		itemActionLimit,
		idempotent(),
		validate("param", idParam),
		validate("json", toolBody),
		async (c) => {
			const { after, before, itemId, message, outcome } = await repairWeapon({
				...me(c),
				itemId: c.req.valid("param").id,
				toolId: c.req.valid("json").toolId,
			});
			const answer = await toolAnswer(c, { itemId, message, title: false });
			return c.json({ ...answer, repair: { after, before, outcome } });
		}
	)
	.post(
		"/items/:id/reinforce",
		describe({
			description:
				"Spends one of your Weapon Reinforcement Kits (`toolId`) on one of your custom weapons at full durability or more: it gets half of its full durability on top, up to 200%. It never fails. Refused, with the kit kept, when the weapon is worn (`WEAPON_WORN`, repair it first) or would go over 200% (`DURABILITY_LIMIT`). Not for a broken weapon or one that never wears (a Legend's).",
			errors: [
				...KIT_ERRORS,
				{ code: "WEAPON_WORN", status: 409 },
				{ code: "DURABILITY_LIMIT", status: 409 },
			],
			response: reinforceView,
			summary: "Reinforce a custom weapon with a Weapon Reinforcement Kit",
			tags: ["inventory"],
		}),
		requireUser,
		itemActionLimit,
		idempotent(),
		validate("param", idParam),
		validate("json", toolBody),
		async (c) => {
			const { after, before, itemId, message } = await reinforceWeapon({
				...me(c),
				itemId: c.req.valid("param").id,
				toolId: c.req.valid("json").toolId,
			});
			const answer = await toolAnswer(c, { itemId, message, title: false });
			return c.json({ ...answer, reinforcement: { after, before } });
		}
	);

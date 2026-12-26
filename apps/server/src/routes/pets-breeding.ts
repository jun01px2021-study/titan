// Breeding and family trees under /api/pets (#2017). ./index.ts mounts this
// before ./pets, whose /:id would take these paths, and asks for the stored 18+
// answer before both writes, as for hatching: what comes out is random and paid.
import {
	breedPetsRequestSchema,
	breedPetsResponseSchema,
	hatchBredEggResponseSchema,
	petBreedingOddsQuerySchema,
	petBreedingOddsResponseSchema,
	petBreedingResponseSchema,
	petFamilyResponseSchema,
	petPartnersResponseSchema,
} from "@hype/contracts/pets/breeding-schemas";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	objectId,
	rateLimit,
	requireUser,
	validate,
} from "../lib/http";
import { idempotent } from "../lib/idempotency";
import { describe } from "../lib/route-meta";
import { breedPets, hatchBredEgg } from "../services/inventory/pets/breeding";
import { petPair } from "../services/inventory/pets/breeding-rules";
import {
	breedingOdds,
	myBredEgg,
	petFamily,
	petPartners,
} from "../services/inventory/pets/breeding-views";
import { idParam, itemActionLimit, me } from "./inventory/shared";

const ITEM_NOT_FOUND = { code: "ITEM_NOT_FOUND", status: 404 };

/** Two pets that can never have young, whatever the player waits for. */
const NO_PAIR = [
	{ code: "SAME_PET", status: 409 },
	{ code: "SAME_GENDER", status: 409 },
	{
		code: "RELATED",
		description: "Parent and young, or two with a parent in common",
		status: 409,
	},
];

const readLimit = rateLimit({
	key: "pets.breeding-read",
	max: 240,
	windowMs: 60_000,
});

export const petsBreedingRoutes = new Hono<AppEnv>()
	.get(
		"/breeding",
		describe({
			description:
				"The egg two of your pets have, with when it can hatch. You can have one at a time; `egg` is null when you can breed.",
			response: petBreedingResponseSchema,
			summary: "Your bred egg",
			tags: ["inventory"],
		}),
		requireUser,
		readLimit,
		async (c) =>
			c.json({
				egg: await myBredEgg(me(c).userId),
				now: new Date().toISOString(),
			})
	)
	.get(
		"/breeding/odds",
		describe({
			description:
				"What a litter of two of your pets costs and what the young can be, in percent, from the numbers the roll itself uses.",
			errors: [ITEM_NOT_FOUND, ...NO_PAIR],
			response: petBreedingOddsResponseSchema,
			summary: "Price and odds of a litter",
			tags: ["inventory"],
		}),
		requireUser,
		readLimit,
		validate("query", petBreedingOddsQuerySchema),
		async (c) => {
			const { a, b } = c.req.valid("query");
			return c.json(breedingOdds(await petPair(me(c).userId, [a, b])));
		}
	)
	.post(
		"/breeding",
		describe({
			description:
				"Breeds two of your pets for credits: you get an egg that can hatch three days later, and both parents rest. `price` is what you agreed to; when the price is another one by now nothing happens. Send an Idempotency-Key: a retry with the same key pays once.",
			errors: [
				ITEM_NOT_FOUND,
				...NO_PAIR,
				{ code: "LITTER_LIMIT", status: 409 },
				{ code: "BABY", status: 409 },
				{ code: "RESTING", status: 409 },
				{ code: "NOT_FED", status: 409 },
				{ code: "PET_IN_TRADE", status: 409 },
				{
					code: "BREEDING_BUSY",
					description: "You have a bred egg already",
					status: 409,
				},
				{ code: "PRICE_CHANGED", status: 409 },
			],
			response: breedPetsResponseSchema,
			summary: "Breed two pets",
			tags: ["inventory"],
		}),
		requireUser,
		itemActionLimit,
		idempotent(),
		validate("json", breedPetsRequestSchema),
		async (c) => c.json(await breedPets(me(c), c.req.valid("json")))
	)
	.post(
		"/breeding/:id/hatch",
		describe({
			description:
				"Hatches your bred egg once it is ready and gives you the pet that comes out. It does not matter where its parents are by now.",
			errors: [
				ITEM_NOT_FOUND,
				{ code: "EGG_NOT_READY", status: 409 },
				{ code: "EGG_HATCHED", status: 409 },
			],
			response: hatchBredEggResponseSchema,
			summary: "Hatch a bred egg",
			tags: ["inventory"],
		}),
		requireUser,
		itemActionLimit,
		idempotent(),
		validate("param", z.object({ id: objectId })),
		async (c) => c.json(await hatchBredEgg(me(c), c.req.valid("param").id))
	)
	.get(
		"/family/:serial",
		describe({
			description:
				"The parents, grandparents and young of a pet, by its item number, for everyone. Empty lists for a pet nobody bred.",
			response: petFamilyResponseSchema,
			summary: "Family tree of a pet",
			tags: ["inventory"],
		}),
		readLimit,
		validate(
			"param",
			z.object({ serial: z.coerce.number().int().min(1).max(1e12) })
		),
		async (c) => c.json(await petFamily(c.req.valid("param").serial))
	)
	.get(
		"/:id/partners",
		describe({
			description:
				"Your pets of the other gender, those that can breed with this one now first, at most 100, each with why it can't.",
			errors: [ITEM_NOT_FOUND],
			response: petPartnersResponseSchema,
			summary: "Partners for a pet",
			tags: ["inventory"],
		}),
		requireUser,
		readLimit,
		validate("param", idParam),
		async (c) =>
			c.json(await petPartners(me(c).userId, c.req.valid("param").id))
	);

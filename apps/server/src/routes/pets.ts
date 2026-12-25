// /api/pets (#1608): the pets of the signed-in player, hatching, feeding and
// naming them, giving them titles (#1949), what an egg can give, and one pet for everyone. The services in
// ../services/inventory/pets decide everything; feeding, naming and
// titles in game use the same ones. Hatching is a random opening: ./index.ts asks for the stored
// 18+ answer first, as for chests.
import {
	feedPetRequestSchema,
	feedPetResponseSchema,
	hatchPetRequestSchema,
	hatchPetResponseSchema,
	petOddsResponseSchema,
	petsResponseSchema,
	publicPetResponseSchema,
	renamePetRequestSchema,
	renamePetResponseSchema,
	setPetTitleRequestSchema,
	setPetTitleResponseSchema,
} from "@hype/contracts/pets/api-schemas";
import { ProfileModel } from "@hype/db";
import { Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	notFound,
	type ProfileDoc,
	rateLimit,
	requireUser,
	validate,
} from "../lib/http";
import { idempotent } from "../lib/idempotency";
import { describe } from "../lib/route-meta";
import { renamePet } from "../services/inventory/pets/care";
import { hatchEgg } from "../services/inventory/pets/hatch";
import { myPets, publicPet } from "../services/inventory/pets/list";
import { petOdds } from "../services/inventory/pets/odds";
import { feedOnSite } from "../services/inventory/pets/site";
import { setPetTitle } from "../services/inventory/pets/titles";
import {
	idParam,
	itemActionLimit,
	me,
	privateInventory,
} from "./inventory/shared";

const ITEM_NOT_FOUND = { code: "ITEM_NOT_FOUND", status: 404 };

const pageQuery = z.object({
	page: z.coerce.number().int().min(1).max(1000).default(1),
});

const readLimit = rateLimit({ key: "pets.read", max: 240, windowMs: 60_000 });

export const petsRoutes = new Hono<AppEnv>()
	.get(
		"/odds",
		describe({
			description:
				"What a pet egg can give, in percent, from the numbers the roll itself uses.",
			response: petOddsResponseSchema,
			summary: "Odds of a pet egg",
			tags: ["inventory"],
		}),
		readLimit,
		(c) => c.json(petOdds())
	)
	.get(
		"/",
		describe({
			description:
				"Your pets, the highest level first, 100 a page, with the one you wear and the foods, eggs and pet titles you have. Wrapped presents are left out.",
			response: petsResponseSchema,
			summary: "Your pets",
			tags: ["inventory"],
		}),
		requireUser,
		readLimit,
		validate("query", pageQuery),
		async (c) => c.json(await myPets(me(c).userId, c.req.valid("query").page))
	)
	.post(
		"/hatch",
		describe({
			description:
				"Uses up one of your pet eggs and gives you the pet that comes out. The odds are at GET /api/pets/odds. Send an Idempotency-Key: a retry with the same key gives the same pet.",
			errors: [
				ITEM_NOT_FOUND,
				{ code: "NOT_AN_EGG", status: 400 },
				{ code: "ITEM_WRAPPED", status: 409 },
				{ code: "ITEM_GONE", status: 409 },
			],
			response: hatchPetResponseSchema,
			summary: "Hatch a pet egg",
			tags: ["inventory"],
		}),
		requireUser,
		itemActionLimit,
		idempotent(),
		validate("json", hatchPetRequestSchema),
		async (c) => c.json(await hatchEgg(me(c), c.req.valid("json").eggId))
	)
	.get(
		"/:id",
		describe({
			description:
				"One pet and its owner, for everyone. How hungry it is stays with its owner.",
			errors: [
				{ code: "NOT_FOUND", status: 404 },
				{ code: "PRIVATE_INVENTORY", status: 403 },
			],
			response: publicPetResponseSchema,
			summary: "One pet",
			tags: ["inventory"],
		}),
		readLimit,
		validate("param", idParam),
		async (c) => {
			const found = await publicPet(c.req.valid("param").id);
			const owner =
				found &&
				(await ProfileModel.findOne({
					userId: found.userId,
				}).lean<ProfileDoc>());
			if (!(found && owner)) {
				throw notFound("This pet does not exist.");
			}
			const viewer = c.get("profile");
			const own = viewer && String(viewer.userId) === String(owner.userId);
			if (owner.settings?.privateInventory && !own) {
				throw privateInventory(owner.name);
			}
			return c.json({
				owner: {
					avatar: owner.avatar ?? "",
					name: owner.name,
					steamId: owner.steamId,
				},
				pet: found.pet,
			});
		}
	)
	.post(
		"/:id/feed",
		describe({
			description:
				"Gives one of your pets one food you have. A full pet refuses it and the food is kept.",
			errors: [
				ITEM_NOT_FOUND,
				{ code: "NOT_OWNED", status: 409 },
				{ code: "PET_FULL", status: 409 },
			],
			response: feedPetResponseSchema,
			summary: "Feed a pet",
			tags: ["inventory"],
		}),
		requireUser,
		itemActionLimit,
		idempotent(),
		validate("param", idParam),
		validate("json", feedPetRequestSchema),
		async (c) =>
			c.json(
				await feedOnSite(
					me(c),
					c.req.valid("param").id,
					c.req.valid("json").food
				)
			)
	)
	.put(
		"/:id/name",
		describe({
			description: "Names one of your pets. An empty name takes it off.",
			errors: [
				ITEM_NOT_FOUND,
				{ code: "INVALID_NAME", status: 400 },
				{ code: "NAME_NOT_ALLOWED", status: 400 },
			],
			response: renamePetResponseSchema,
			summary: "Name a pet",
			tags: ["inventory"],
		}),
		requireUser,
		itemActionLimit,
		idempotent(),
		validate("param", idParam),
		validate("json", renamePetRequestSchema),
		async (c) =>
			c.json({
				pet: await renamePet(
					me(c),
					c.req.valid("param").id,
					c.req.valid("json").name
				),
			})
	)
	.put(
		"/:id/title",
		describe({
			description:
				"Gives one of your pets a title: one of your pet titles (`id`), which leaves the pet it was on, or one the pet earned (`earned`). With both null it takes the title off.",
			errors: [
				ITEM_NOT_FOUND,
				{ code: "NOT_A_PET_TITLE", status: 400 },
				{ code: "TITLE_NOT_EARNED", status: 409 },
				{ code: "ITEM_WRAPPED", status: 409 },
			],
			response: setPetTitleResponseSchema,
			summary: "Give a pet a title",
			tags: ["inventory"],
		}),
		requireUser,
		itemActionLimit,
		idempotent(),
		validate("param", idParam),
		validate("json", setPetTitleRequestSchema),
		async (c) =>
			c.json({
				pet: await setPetTitle(
					me(c),
					c.req.valid("param").id,
					c.req.valid("json")
				),
			})
	);

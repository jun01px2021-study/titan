// The loadouts I wear on Titan's servers (#1726), mounted before the loadout
// routes by ./index.ts, at /api/tf2/creations/loadouts:
//
//   GET    /active           user  my active loadout of each class that has one
//   PUT    /active           user  wear one of my own; it replaces its class's
//   DELETE /active/:class    user  wear my own Steam items on that class again
//
// These are about the loadout preset the player uses now. The loadout page
// shows and changes every preset:
//
//   GET    /active/presets/:preset   user  what I wear in it, with every item
//   PUT    /active/presets/:preset   user  one class's items: saved and worn
//   PUT    /active/presets           user  the same for many classes and presets
//   PUT    /active/presets/:preset/wear   user  saved or shared loadouts go on (#2031)
//
// Each answers the whole list (the last one of each preset it changed), so the
// page needs no second read.
//
// And for the item picker's "Most worn" order (#1910):
//
//   GET    /worn             public  how many players wear each TF2 item
//
// And what the player's own loadout items counted (#1911):
//
//   GET    /active/counts    user  what my Strange loadout items counted

import { loadoutPresetSchema } from "@hype/contracts/loadout-presets";
import {
	type ActiveLoadouts,
	activeLoadoutsSchema,
	type PresetLoadouts,
	presetLoadoutsSchema,
	useLoadoutSchema,
	weaponCountsSchema,
	wornItemsSchema,
} from "@hype/contracts/tf2-creations/active";
import {
	TF_CLASSES,
	tfClassSchema,
} from "@hype/contracts/tf2-creations/common";
import { loadoutContract } from "@hype/contracts/tf2-creations/loadout";
import {
	type SavedPresets,
	savedPresetsSchema,
	savePresetsSchema,
} from "@hype/contracts/tf2-creations/preset-changes";
import { wearOnPresetSchema } from "@hype/contracts/tf2-creations/wear";
import { type Context, Hono } from "hono";
import { z } from "zod";

import {
	type AppEnv,
	cacheFor,
	currentProfile,
	currentUser,
	rateLimit,
	requireUser,
	validate,
} from "../../lib/http";
import { idempotent } from "../../lib/idempotency";
import { describe } from "../../lib/route-meta";
import { isFlagEnabled } from "../../services/core/flags";
import {
	activeLoadouts,
	clearLoadout,
	wearLoadout,
} from "../../services/tf2/creations/active";
import {
	presetLoadouts,
	savePresetLoadouts,
} from "../../services/tf2/creations/preset-loadouts";
import type { CreationService } from "../../services/tf2/creations/service";
import { weaponCounts } from "../../services/tf2/creations/weapon-counts";
import { wearOnPreset } from "../../services/tf2/creations/wear";
import {
	WORN_ITEMS_TTL_MS,
	wornItems,
} from "../../services/tf2/creations/worn-items";
import { assertNotBanned } from "../chat/context";
import { me } from "../inventory/shared";
import { creationRateLimits } from "./limits";
import { limitBody } from "./routes";

const tags = ["tf2-creations"];

const presetParam = z.object({ preset: loadoutPresetSchema });

/** Room for every class of every preset, with a full look on each item. */
const PRESETS_BODY = limitBody(16 * loadoutContract.limits.maxRequestBytes);

/** Room for a full loadout on every class. */
const WEAR_BODY = limitBody(
	TF_CLASSES.length * loadoutContract.limits.maxRequestBytes
);

const BAD_ITEMS = [
	{ code: "LOADOUT_ITEMS_INVALID", status: 400 },
	{ code: "CREATION_QUOTA_EXCEEDED", status: 409 },
	{ code: "PRESET_NOT_FOUND", status: 404 },
	{ code: "TF2_CATALOG_UNAVAILABLE", status: 503 },
] as const;

/** The preset the player uses now. */
const presetInUse = (c: Context<AppEnv>): number =>
	currentProfile(c).gameSettings?.loadoutPreset ?? 0;

async function answer(c: Context<AppEnv>): Promise<ActiveLoadouts> {
	const [active, enabled] = await Promise.all([
		activeLoadouts(currentUser(c).id, presetInUse(c)),
		isFlagEnabled("wearLoadouts"),
	]);
	return { active, enabled };
}

async function presetAnswer(
	userId: string,
	preset: number
): Promise<PresetLoadouts> {
	const [loadouts, enabled] = await Promise.all([
		presetLoadouts(userId, preset),
		isFlagEnabled("wearLoadouts"),
	]);
	return { enabled, loadouts };
}

async function presetsAnswer(
	userId: string,
	presets: readonly number[]
): Promise<SavedPresets> {
	const [saved, enabled] = await Promise.all([
		Promise.all(
			presets.map(async (preset) => ({
				loadouts: await presetLoadouts(userId, preset),
				preset,
			}))
		),
		isFlagEnabled("wearLoadouts"),
	]);
	return { enabled, presets: saved };
}

export function activeLoadoutRoutes(service: () => CreationService) {
	const limits = creationRateLimits("loadout");
	const writeLimit = rateLimit(limits.write);

	return new Hono<AppEnv>()
		.get(
			"/worn",
			describe({
				response: wornItemsSchema,
				summary: "How many players wear each TF2 item",
				tags,
			}),
			rateLimit(limits.read),
			async (c) => {
				cacheFor(c, WORN_ITEMS_TTL_MS / 1000);
				return c.json(await wornItems());
			}
		)
		.get(
			"/active",
			describe({
				response: activeLoadoutsSchema,
				summary: "The loadouts I wear on Titan's servers, one per class",
				tags,
			}),
			requireUser,
			rateLimit(limits.read),
			async (c) => c.json(await answer(c))
		)
		.put(
			"/active",
			describe({
				errors: [
					{ code: "NOT_FOUND", status: 404 },
					{ code: "FORBIDDEN", status: 403 },
				],
				response: activeLoadoutsSchema,
				summary: "Wear one of my loadouts on Titan's servers",
				tags,
			}),
			requireUser,
			writeLimit,
			idempotent({ required: false }),
			validate("json", useLoadoutSchema),
			async (c) => {
				assertNotBanned(c);
				const userId = currentUser(c).id;
				const { slug } = c.req.valid("json");
				await wearLoadout(
					await service().loadOwned(slug, userId),
					presetInUse(c)
				);
				return c.json(await answer(c));
			}
		)
		.get(
			"/active/counts",
			describe({
				description:
					"What every Strange loadout item I used on Titan's servers counted: `kills` on players, and in `parts` its Strange Parts and what it counts by itself, such as the buildings a Sapper sapped. `defindex` is the item's number in the game (an Australium's is that of its gold twin), `type` TF2's number of what is counted. An item that counted nothing yet is left out.",
				response: weaponCountsSchema,
				summary: "What my Strange loadout items counted",
				tags,
			}),
			requireUser,
			rateLimit(limits.read),
			async (c) => c.json(await weaponCounts(currentUser(c).id))
		)
		.get(
			"/active/presets/:preset",
			describe({
				response: presetLoadoutsSchema,
				summary: "The loadouts I wear in a preset, with their items",
				tags,
			}),
			requireUser,
			rateLimit(limits.read),
			validate("param", presetParam),
			async (c) =>
				c.json(
					await presetAnswer(currentUser(c).id, c.req.valid("param").preset)
				)
		)
		.put(
			"/active/presets/:preset",
			describe({
				description:
					"The items of one class (`class`) in a preset: kept in a private draft and worn from the next spawn. A loadout I saved, or wear in another preset too, stays as it is: `saved` names it and says whether the class wears other items by now.",
				errors: [...BAD_ITEMS],
				response: presetLoadoutsSchema,
				summary: "Change what I wear on a class in a preset",
				tags,
			}),
			requireUser,
			writeLimit,
			idempotent({ required: false }),
			validate("param", presetParam),
			validate("json", loadoutContract.payload),
			async (c) => {
				assertNotBanned(c);
				const userId = currentUser(c).id;
				const { preset } = c.req.valid("param");
				await savePresetLoadouts(service(), me(c), [
					{ payload: c.req.valid("json"), preset },
				]);
				return c.json(await presetAnswer(userId, preset));
			}
		)
		.put(
			"/active/presets/:preset/wear",
			describe({
				description:
					"Puts loadouts on up to nine classes of a preset at once: one of my own, a copy of one I can open, items from a link, or my Steam items again (`slug` null). All of them or, when one is refused, none. Unsaved picks a class had go into my list of loadouts; an Undo sends their `slug` back with `from`, the `saved` loadout they began with. A weapon kept in MvM leaves a slot the loadout has a weapon for, unless `kept` says otherwise.",
				errors: [
					...BAD_ITEMS,
					{ code: "NAME_NOT_ALLOWED", status: 400 },
					{ code: "WRONG_SLOT", status: 400 },
					{ code: "NOT_FOUND", status: 404 },
					{ code: "ITEM_NOT_FOUND", status: 404 },
					{ code: "WRONG_CLASS", status: 409 },
					{ code: "PAYLOAD_TOO_LARGE", status: 413 },
				],
				response: presetLoadoutsSchema,
				summary: "Wear saved or shared loadouts in a preset",
				tags,
			}),
			requireUser,
			writeLimit,
			WEAR_BODY,
			idempotent({ required: false }),
			validate("param", presetParam),
			validate("json", wearOnPresetSchema),
			async (c) => {
				assertNotBanned(c);
				const { preset } = c.req.valid("param");
				await wearOnPreset(service(), me(c), preset, c.req.valid("json").wears);
				return c.json(await presetAnswer(currentUser(c).id, preset));
			}
		)
		.put(
			"/active/presets",
			describe({
				description:
					"The items of many classes and presets, saved like one: all of them or, when one is refused, none. `kept` sets the weapons kept in MvM of the class, or null to take one out of its slot. Answers every preset that changed.",
				errors: [
					...BAD_ITEMS,
					{ code: "WRONG_SLOT", status: 400 },
					{ code: "ITEM_NOT_FOUND", status: 404 },
					{ code: "PAYLOAD_TOO_LARGE", status: 413 },
				],
				response: savedPresetsSchema,
				summary: "Change what I wear on many classes and presets at once",
				tags,
			}),
			requireUser,
			writeLimit,
			PRESETS_BODY,
			idempotent({ required: false }),
			validate("json", savePresetsSchema),
			async (c) => {
				assertNotBanned(c);
				const userId = currentUser(c).id;
				const { changes } = c.req.valid("json");
				await savePresetLoadouts(service(), me(c), changes);
				return c.json(
					await presetsAnswer(userId, [
						...new Set(changes.map(({ preset }) => preset)),
					])
				);
			}
		)
		.delete(
			"/active/:class",
			describe({
				response: activeLoadoutsSchema,
				summary: "Wear my own Steam items on this class again",
				tags,
			}),
			requireUser,
			writeLimit,
			idempotent({ required: false }),
			validate("param", z.object({ class: tfClassSchema })),
			async (c) => {
				await clearLoadout(
					currentUser(c).id,
					c.req.valid("param").class,
					presetInUse(c)
				);
				return c.json(await answer(c));
			}
		);
}

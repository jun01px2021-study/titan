// The farm world: the farms players can visit, and one farm as a visitor
// sees it. Served by `/api/farm/world`. A visit shows what stands on the
// land and nothing of what its owner holds: no drips, seeds, pay or prices.
import { z } from "zod";

import {
	type FarmCropState,
	type FarmState,
	farmCropStateSchema,
	farmStateSchema,
} from "./farm";
import type { CursorPage } from "./pagination";
import type { PlayerRef } from "./stats";

/** Farms on one page of the world. */
export const FARM_WORLD_PAGE = 24;
/** The longest name to search for. */
export const FARM_WORLD_SEARCH_MAX = 64;

/** A crop as the list draws it: which one, and how far it is. */
export type FarmWorldCrop = Pick<
	FarmCropState,
	"bed" | "id" | "name" | "need" | "stage"
>;

/** One farm in the list. */
export interface FarmWorldEntry {
	/** Beds the farm has. */
	beds: number;
	/** What grows now, in bed order. */
	crops: FarmWorldCrop[];
	/** Crops collected, all time. */
	harvests: number;
	player: PlayerRef;
}

/** `GET /api/farm/world`. */
export type FarmWorldPage = CursorPage<FarmWorldEntry>;

/** The farm before or after this one in the world. */
export interface FarmNeighbour {
	name: string;
	steamId: string;
}

/** Whether a friend may water here now. */
export interface FarmVisitWater {
	/** When the friendship is old enough; null when it is. */
	eligibleAt: string | null;
	/** True once the visitor watered these crops today (UTC). */
	wateredToday: boolean;
}

/** `GET /api/farm/world/:steamId`: one farm, to look at. */
export interface FarmVisit
	extends Pick<
		FarmState,
		"beds" | "buildings" | "crop" | "crops" | "harvests" | "soils"
	> {
	/** Null for a visitor who is not a friend of the owner. */
	friend: FarmVisitWater | null;
	/** True on the visitor's own farm. */
	mine: boolean;
	next: FarmNeighbour | null;
	player: PlayerRef;
	previous: FarmNeighbour | null;
}

const playerSchema = z.object({
	avatar: z.string(),
	name: z.string(),
	nameColor: z.string(),
	steamId: z.string(),
});
const neighbourSchema = z.object({ name: z.string(), steamId: z.string() });

/** Response doc of `GET /api/farm/world` (the OpenAPI export). */
export const farmWorldPageSchema = z.object({
	items: z.array(
		z.object({
			beds: z.number().int(),
			crops: z.array(
				farmCropStateSchema.pick({
					bed: true,
					id: true,
					name: true,
					need: true,
					stage: true,
				})
			),
			harvests: z.number().int(),
			player: playerSchema,
		})
	),
	nextCursor: z.string().nullable(),
});

/** Response doc of `GET /api/farm/world/:steamId`. */
export const farmVisitSchema = farmStateSchema
	.pick({
		beds: true,
		buildings: true,
		crop: true,
		crops: true,
		harvests: true,
		soils: true,
	})
	.extend({
		friend: z
			.object({
				eligibleAt: z.string().nullable(),
				wateredToday: z.boolean(),
			})
			.nullable(),
		mine: z.boolean(),
		next: neighbourSchema.nullable(),
		player: playerSchema,
		previous: neighbourSchema.nullable(),
	});

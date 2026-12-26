// Everything a class can put in a slot of a TF2 loadout, by item number: what a
// random slot set to "everything" picks from (#2285). The same list as the
// site's item picker (@hype/contracts/tf2-items/pool) without its tournament
// medals, read through the server's one TF2 file source and kept until a file
// is read anew.

import type { TfClass } from "@hype/contracts/tf2-creations/common";
import type { RandomSlotName } from "@hype/contracts/tf2-creations/random";
import { isMedal, poolNumbers } from "@hype/contracts/tf2-items/pool";
import { TAUNTS_FILE, tauntsFileSchema } from "@hype/contracts/tf2-items/skin";
import { z } from "zod";

import { Tf2CatalogUnavailable, type Tf2JsonSource } from "./json-source";
import { tf2JsonSource } from "./source";

export interface ClassPools {
	/** The item numbers, oldest first. Throws Tf2CatalogUnavailable. */
	pool: (tfClass: TfClass, slot: RandomSlotName) => Promise<readonly number[]>;
}

const classFileSchema = z.object({
	items: z.record(
		z.string(),
		z.object({
			i: z.string().optional(),
			m: z.string().optional(),
			n: z.string(),
			nm: z.number().optional(),
			r: z.array(z.string()).optional(),
			s: z.string(),
		})
	),
});

function parsed<T>(name: string, schema: z.ZodType<T>, raw: unknown): T {
	const result = schema.safeParse(raw);
	if (!result.success) {
		throw new Tf2CatalogUnavailable(
			`${name} does not have the shape the random slots expect`,
			result.error
		);
	}
	return result.data;
}

/** The pools over a TF2 file source. */
export function createClassPools(source: Tf2JsonSource): ClassPools {
	const derived = new WeakMap<object, Map<string, readonly number[]>>();

	async function kept(
		name: string,
		key: string,
		derive: (raw: unknown) => readonly number[]
	): Promise<readonly number[]> {
		const raw = await source.load(name);
		if (typeof raw !== "object" || raw === null) {
			return derive(raw);
		}
		const pools = derived.get(raw) ?? new Map<string, readonly number[]>();
		derived.set(raw, pools);
		const pool = pools.get(key) ?? derive(raw);
		pools.set(key, pool);
		return pool;
	}

	return {
		pool: (tfClass, slot) => {
			if (slot === "taunt") {
				return kept(TAUNTS_FILE, tfClass, (raw) => {
					const { items } = parsed(TAUNTS_FILE, tauntsFileSchema, raw);
					const taunts = Object.entries(items)
						.filter(([, { classes }]) => classes.includes(tfClass))
						.map(([key, { name }]) => [key, { n: name, s: slot }] as const);
					return poolNumbers(Object.fromEntries(taunts), slot);
				});
			}
			const file = `items-${tfClass}.json`;
			return kept(file, slot, (raw) => {
				const { items } = parsed(file, classFileSchema, raw);
				return poolNumbers(items, slot).filter(
					(defindex) => !isMedal(items[String(defindex)] ?? {})
				);
			});
		},
	};
}

let shared: ClassPools | undefined;

/** The running server's pools. */
export function classPools(): ClassPools {
	shared ??= createClassPools(tf2JsonSource());
	return shared;
}

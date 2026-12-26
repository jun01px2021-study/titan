// The gender of a pet (#2017), as a filter of the inventory. It is stored on
// the copy and follows from its birthday where a pet has none stored, so
// `petGender` reads the player's own pets first, and the list is narrowed to
// the ones that fit by `_id` (as the broken weapons are, ./copy-filters.ts).
import type { InventoryFacets } from "@hype/contracts/inventory";
import { isPetType } from "@hype/contracts/pets";
import { type PetGender, petGender } from "@hype/contracts/pets/gender";
import { InventoryItemModel, type mongoose } from "@hype/db";

import { type CatalogItem, storeCatalog } from "./catalog-cache";
import { oid } from "./owned-counts";
import { type PageFilters, pageDefs, type pageFacets } from "./page-filters";
import { stackKey } from "./unusual-stacks";

type Owned = Parameters<typeof pageFacets>[0][number];
type Genders = NonNullable<InventoryFacets["genders"]>;

interface PetRow {
	_id: mongoose.Types.ObjectId;
	itemId: unknown;
	pet: { born: Date; gender?: string | null };
	shiny?: boolean | null;
	unusual?: number | null;
	wrap?: { by?: unknown } | null;
}

/** The pets among the copies `base` finds, by the item index. */
async function readPets(base: Record<string, unknown>): Promise<PetRow[]> {
	const items = [...(await storeCatalog()).values()];
	const pets = items.filter(({ type }) => isPetType(type));
	if (pets.length === 0) {
		return [];
	}
	const filter: Record<string, unknown> = {
		...base,
		itemId: { $in: pets.map(({ id }) => oid(id)) },
		pet: { $ne: null },
	};
	return await InventoryItemModel.find(filter, {
		itemId: 1,
		"pet.born": 1,
		"pet.gender": 1,
		shiny: 1,
		unusual: 1,
		"wrap.by": 1,
	}).lean<PetRow[]>();
}

/** How many rows the page would list of one gender, with the other filters on. */
function countRows(
	pets: readonly PetRow[],
	items: ReadonlyMap<string, CatalogItem>,
	filters: PageFilters
): number {
	const stacks = new Map<string, Owned>();
	for (const { itemId, shiny, unusual, wrap } of pets) {
		const item = items.get(String(itemId));
		const effect = unusual && unusual > 0 ? unusual : null;
		const wrapped = Boolean(wrap?.by);
		const key = `${stackKey(itemId, effect, shiny === true)}|${wrapped}`;
		const stack = stacks.get(key);
		if (stack) {
			stack.count += 1;
		} else if (item) {
			stacks.set(key, {
				count: 1,
				effect,
				item,
				shiny: shiny === true,
				...(wrapped ? { wrapped: {} } : {}),
			});
		}
	}
	const listed = pageDefs([...stacks.values()], filters);
	return filters.mode === "group"
		? listed.length
		: listed.reduce((sum, { count }) => sum + count, 0);
}

/**
 * What narrows `base` to the pets of the gender asked for, and how many of
 * each there are. `base` already leaves out the presents the viewer may not
 * look into, so no count tells what is inside one.
 */
export async function petGenders(
	base: Record<string, unknown>,
	input: PageFilters
): Promise<{
	and: object[];
	count: (owned: readonly Owned[]) => Promise<Genders | null>;
}> {
	const wanted = input.gender;
	const asked = wanted ? await readPets(base) : null;
	const of = (pets: readonly PetRow[], gender: PetGender) =>
		pets.filter(({ pet }) => petGender(pet) === gender);
	return {
		and:
			asked && wanted
				? [{ _id: { $in: of(asked, wanted).map(({ _id }) => _id) } }]
				: [],
		count: async (owned) => {
			// A pet never breaks and never drops on a map.
			if (input.broken === "only" || input.map) {
				return null;
			}
			const any = asked ?? owned.some(({ item }) => isPetType(item.type));
			if (!any) {
				return null;
			}
			const pets = asked ?? (await readPets(base));
			const items = await storeCatalog();
			const female = countRows(of(pets, "female"), items, input);
			const male = countRows(of(pets, "male"), items, input);
			return female + male > 0 ? { female, male } : null;
		},
	};
}

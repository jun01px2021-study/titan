// Pet species by their number in pets.cfg (#1608). The data is in
// ./species-rows, which a test keeps equal to that file.
import type { PetFoodKey } from "./care";
import { PET_SPECIES_ROWS } from "./species-rows";

/** Sizes in percent of the `modelscale` in pets.cfg. */
export interface PetSizeLimits {
	max: number;
	min: number;
}

/** The limits of a species without `size_min` and `size_max` in pets.cfg. */
export const PET_SIZE_LIMITS: Readonly<PetSizeLimits> = { max: 125, min: 80 };

export interface PetSpecies {
	/** Whether the model can be tinted. */
	colourable: boolean;
	/** The food it likes best (PET_FOODS, ./care). */
	favourite: PetFoodKey;
	/** Its number in pets.cfg. */
	id: number;
	name: string;
	/** How small and how big one can be (`size_min`, `size_max`). */
	size: Readonly<PetSizeLimits>;
	/** The skin it normally has, a real skin number of the model. */
	skin: number;
	/** How many skins the model has: 0 to `skins` - 1. */
	skins: number;
}

function parseRow(row: string): PetSpecies {
	const [id, name = "", colour, skin, skins, favourite, min, max] =
		row.split("|");
	return {
		colourable: colour === "1",
		favourite: favourite as PetFoodKey,
		id: Number(id),
		name,
		size: {
			max: Number(max ?? PET_SIZE_LIMITS.max),
			min: Number(min ?? PET_SIZE_LIMITS.min),
		},
		skin: Number(skin),
		skins: Number(skins),
	};
}

/** Every species, by number. */
export const PET_SPECIES: ReadonlyMap<number, PetSpecies> = new Map(
	PET_SPECIES_ROWS.map(parseRow).map((species) => [species.id, species])
);

/** Species that wait for a good picture: no egg gives one until it is there. */
const WITHOUT_PICTURE: ReadonlySet<number> = new Set<number>();

/** The species an egg can give, all with the same chance. */
export const EGG_SPECIES: readonly PetSpecies[] = [
	...PET_SPECIES.values(),
].filter(({ id }) => !WITHOUT_PICTURE.has(id));

/** The species of a pets.cfg number, or null when there is none. */
export const petSpecies = (id: number): PetSpecies | null =>
	PET_SPECIES.get(id) ?? null;

/** Every real skin number of a species, its normal one first. */
export function petSkins(species: PetSpecies): number[] {
	const others = Array.from({ length: species.skins }, (_, skin) => skin);
	return [species.skin, ...others.filter((skin) => skin !== species.skin)];
}

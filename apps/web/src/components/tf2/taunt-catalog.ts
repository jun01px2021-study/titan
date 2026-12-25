// The taunts a class can do beside its items in the TF2 catalog: TF2's, from
// the published list, and Titan's own (#1696), from our table. No React here.

import { itemImageUrl } from "@hype/contracts/items";
import {
	TAUNT_NAME_PREFIX,
	TAUNTS,
	titanTauntDefindex,
} from "@hype/contracts/taunts";
import type { TauntsFile } from "@hype/contracts/tf2-items/skin";
import {
	type CatalogEntry,
	type ClassCatalog,
	TF_CLASSES,
	type TfClass,
} from "@hype/tf-stage";

/** Titan's own taunts the class can do. Which of them a player has is up to
 * the list that shows them. */
const titanTaunts = (cls: TfClass): [string, CatalogEntry][] =>
	TAUNTS.filter(({ classes }) => classes.includes(cls)).map(
		({ classes, image, name, slug }) => [
			String(titanTauntDefindex(slug)),
			{
				c: classes.length,
				i: itemImageUrl(image),
				n: `${TAUNT_NAME_PREFIX}${name}`,
				s: "taunt",
			},
		]
	);

/** The class's catalog with its taunts, TF2's and Titan's, as items of the
 * taunt slots. */
export function withTaunts(
	catalog: ClassCatalog,
	{ items }: TauntsFile,
	cls: TfClass
): ClassCatalog {
	const taunts = Object.entries(items)
		.filter(([, taunt]) => taunt.classes.includes(cls))
		.map(([defindex, taunt]): [string, CatalogEntry] => {
			const { classes, name, picture, props } = taunt;
			return [
				defindex,
				{
					n: name,
					s: "taunt",
					...(classes.length < TF_CLASSES.length ? { c: classes.length } : {}),
					...(picture ? { i: picture } : {}),
					...(props?.includes(cls) ? { np: 1 as const } : {}),
				},
			];
		});
	return {
		...catalog,
		items: {
			...catalog.items,
			...Object.fromEntries([...taunts, ...titanTaunts(cls)]),
		},
	};
}

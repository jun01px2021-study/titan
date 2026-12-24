// The bundle of every profile theme (#1850): the theme and its five pieces at
// the theme's bundle price. A theme added to the catalogue gets its bundle by
// itself; one that exists is staff's to rename, reprice or switch off, so it is
// never written again.
import {
	THEME_FLAIR,
	themeBundleCents,
	themeSetIds,
} from "@hype/contracts/flair-catalog";
import { flairBlurb } from "@hype/contracts/flair-words";
import { ShopBundleModel } from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";

import { siteStoreItems } from "../inventory/site-items";

/** Adds the missing theme bundles; how many. */
export async function ensureThemeBundles(): Promise<number> {
	const known = new Set<string>(
		await ShopBundleModel.distinct("slug", {
			slug: { $in: THEME_FLAIR.map(({ id }) => id) },
		})
	);
	const missing = THEME_FLAIR.filter(({ id }) => !known.has(id));
	if (missing.length === 0) {
		return 0;
	}
	const items = await siteStoreItems(
		"flair",
		missing.flatMap(({ id }) => themeSetIds(id))
	);
	const docs = missing.flatMap((theme) => {
		const { id, name, quality } = theme;
		const set = themeSetIds(id).flatMap((piece) => {
			const itemId = items.get(piece);
			return itemId ? [{ itemId, quantity: 1 }] : [];
		});
		// Not all of it is in the item list yet: the next run adds the bundle.
		return set.length === themeSetIds(id).length
			? [
					{
						description: flairBlurb(theme),
						items: set,
						name: `${name} Bundle`,
						price: themeBundleCents(quality),
						slug: id,
						theme: id,
					},
				]
			: [];
	});
	if (docs.length === 0) {
		return 0;
	}
	try {
		return (await ShopBundleModel.insertMany(docs, { ordered: false })).length;
	} catch (error) {
		// Another replica was first.
		if (isDuplicateKeyError(error)) {
			return 0;
		}
		throw error;
	}
}

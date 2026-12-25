import {
	type FeatureSwitches,
	isHeldOffHref,
} from "@hype/contracts/feature-switches";
import {
	defaultFeatureFlags,
	type FeatureFlags,
} from "@hype/contracts/flag-registry";

import { internalItems, navGroups } from "./nav";
import { isFlagOn } from "./nav-rules";

/**
 * Public section pages from the nav, for the sitemap's sections file (detail
 * pages come from the API's listings, lib/seo-sitemap-data.ts), less any
 * section the API holds off.
 */
export function sitemapPaths(
	switches: FeatureSwitches,
	flags: FeatureFlags = defaultFeatureFlags()
): string[] {
	const paths = new Set<string>();
	for (const group of navGroups) {
		for (const item of internalItems(group.items)) {
			if (item.auth || item.minRole || !isFlagOn(item.flag, flags)) {
				continue;
			}
			paths.add(item.href);
			for (const child of item.children ?? []) {
				if (!(child.auth || child.minRole || !isFlagOn(child.flag, flags))) {
					paths.add(child.href);
				}
			}
		}
	}
	return [...paths].filter((path) => !isHeldOffHref(path, switches));
}

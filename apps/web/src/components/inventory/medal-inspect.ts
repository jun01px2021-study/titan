import type { BadgeSheetStep } from "@/components/badges/badge-sheet";
import type { BadgeSheetRequest } from "@/components/badges/badge-window-store";
import { medalRequest } from "@/components/social/profile-medal-sheet";

import { type MedalSources, medalCollection } from "./medals/medal-catalog";

/**
 * What Inspect opens for a medal in the Inventory (#1546): the profile's own
 * view of it, on that medal. `styled` is what the inspected copy adds to its
 * medal (#1678). Null when the medal is not in the collection.
 */
export function medalItemRequest(
	id: string,
	sources: MedalSources,
	who: string,
	styled?: Pick<BadgeSheetStep, "after" | "extra">
): BadgeSheetRequest | null {
	for (const group of medalCollection(sources)) {
		const medal = group.medals.find((m) => m.id === id);
		if (medal) {
			return medalRequest(group, medal, {
				fallback: { career: 0 },
				sources,
				styled: ({ id: shown }) => (shown === id ? (styled ?? {}) : {}),
				who,
			});
		}
	}
	return null;
}

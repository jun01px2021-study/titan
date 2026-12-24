import type { GalleryPage } from "@hype/contracts/gallery";
import { GALLERY_MAP_SET } from "@hype/contracts/gallery-submissions";
import type { GallerySubmission } from "@hype/contracts/gallery-submissions-schemas";

import { api } from "@/lib/api-client";

/**
 * The accepted screenshots of a map, the ones added last first. This read is
 * never a shared copy, so what staff just accepted is there.
 */
export const mapPicturesQuery = (map: string) =>
	({
		queryFn: () =>
			api.get<GalleryPage>(`/api/gallery/${GALLERY_MAP_SET}`, {
				map,
				order: "added",
			}),
		queryKey: ["gallery", GALLERY_MAP_SET, map],
		staleTime: 30_000,
	}) as const;

/** The player's own screenshots for this map's gallery staff have yet to see. */
export const waitingFor = (
	map: string,
	mine: readonly GallerySubmission[]
): GallerySubmission[] =>
	mine.filter(
		(shot) =>
			shot.place === "map" &&
			shot.status === "pending" &&
			shot.map?.toLowerCase() === map.toLowerCase()
	);

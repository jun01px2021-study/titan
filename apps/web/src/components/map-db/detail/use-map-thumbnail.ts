"use client";

import { GALLERY_SUBMISSIONS_PATH } from "@hype/contracts/gallery-submissions";
import type { GalleryThumbnailResult } from "@hype/contracts/gallery-submissions-schemas";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { api, errorMessage } from "@/lib/api-client";
import { toast } from "@/lib/toast";

import { mapPicturesQuery } from "./map-screenshots-data";

/** Staff make a picture of the gallery the map's thumbnail, or undo that. */
export function useMapThumbnail(map: string) {
	const queryClient = useQueryClient();
	const router = useRouter();
	return useMutation({
		mutationFn: ({ key, on }: { key: string; on: boolean }) => {
			const path = `${GALLERY_SUBMISSIONS_PATH}/admin/map-pictures/${encodeURIComponent(key)}/thumbnail`;
			return on
				? api.put<GalleryThumbnailResult>(path)
				: api.delete<GalleryThumbnailResult>(path);
		},
		onError: (error) => toast.error(errorMessage(error)),
		onSettled: () =>
			queryClient.invalidateQueries({
				queryKey: mapPicturesQuery(map).queryKey,
			}),
		onSuccess: ({ thumbnail }) => {
			// The top of the page shows it too, once its shared copy is renewed.
			router.refresh();
			toast.success(
				thumbnail
					? "It is the map's thumbnail now. Pages show it within a minute or two."
					: "The map has its usual picture again. Pages show it within a minute or two."
			);
		},
	});
}

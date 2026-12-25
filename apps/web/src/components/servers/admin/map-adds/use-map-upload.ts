"use client";

import {
	MAP_PARTS_PATH,
	type MapAdd,
	type MapAddUpload,
} from "@hype/contracts/staff-map-adds";

import { withQuery } from "@/lib/api-client";

import {
	createMapAdd,
	type NewMapAdd,
	startMapAdd,
	tellAdded,
	useKeepMapAdd,
	useRefreshMapAdds,
} from "./map-add-queries";
import { usePartsUpload } from "./use-parts-upload";

type UploadBody = Extract<NewMapAdd, { source: "upload" }>;

/** The upload of a map that staff add. */
export function useMapUpload() {
	const upload = usePartsUpload<MapAdd, UploadBody>({
		create: createMapAdd,
		keep: useKeepMapAdd(),
		partUrl: (add, { file, part }) =>
			withQuery(MAP_PARTS_PATH, { addId: add.id, file, part }),
		refresh: useRefreshMapAdds(),
		start: (add) => startMapAdd(add.id),
	});
	return {
		...upload,
		/** Goes on with an upload of before: `files` are those not all there. */
		resume: (add: MapAdd, there: MapAddUpload, files: readonly File[]) =>
			upload.resume(add, there, files, tellAdded),
	};
}

export type MapUpload = ReturnType<typeof useMapUpload>;

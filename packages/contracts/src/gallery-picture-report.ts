/**
 * How a report names a gallery picture (#2062): its set and key in one id,
 * "weare-0a1b2c3d4e5f". The same picture can be in two sets, each with a row
 * of its own.
 *
 * Import-free at run time (no zod), so the picture viewer can use it.
 */
import type { GalleryStoredSetId } from "./gallery";

export interface GalleryPictureRef {
	key: string;
	set: GalleryStoredSetId;
}

const REPORT_ID = /^(weare|history|maps)-([0-9a-f]{12})$/;

/** `targetId` of a report of type "gallery_picture". */
export const pictureReportId = ({ key, set }: GalleryPictureRef): string =>
	`${set}-${key}`;

/** The picture of such an id, or null when it is not one. */
export function pictureOfReport(id: string): GalleryPictureRef | null {
	const [, set, key] = REPORT_ID.exec(id) ?? [];
	return set && key ? { key, set: set as GalleryStoredSetId } : null;
}

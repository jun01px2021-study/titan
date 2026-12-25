// A picture of a wall or a map's gallery as the report button names it
// (#2062): "<set>-<key>". The server looks the row up itself, hidden ones too,
// so a report made just after staff took the picture down still arrives.
import type { GalleryStoredSetId, GalleryWidth } from "@hype/contracts/gallery";
import { pictureOfReport } from "@hype/contracts/gallery-picture-report";
import { galleryPictureHref } from "@hype/contracts/gallery-submissions";
import { galleryVideoFile } from "@hype/contracts/gallery-videos";
import { GalleryImageModel, type mongoose } from "@hype/db";

import { GALLERY_MEDIA_BASE } from "./images-keys";

type Id = mongoose.Types.ObjectId;

/** What a report and its page on the staff console read of the row. */
export interface ReportedImage {
	_id: Id;
	caption?: string | null;
	createdAt?: Date;
	credit?: { name: string; steamId?: string | null; userId?: Id | null } | null;
	height: number;
	hidden?: boolean;
	hiddenAt?: Date | null;
	hiddenBy?: Id | null;
	key: string;
	map?: string | null;
	set: GalleryStoredSetId;
	source: "archive" | "submission";
	video?: { bytes: number; seconds?: number | null } | null;
	width: number;
}

/** The picture of a report's id, or null when there is no such row. */
export async function reportedImage(id: string): Promise<ReportedImage | null> {
	const ref = pictureOfReport(id);
	return ref
		? await GalleryImageModel.findOne({
				key: ref.key,
				set: ref.set,
			}).lean<ReportedImage | null>()
		: null;
}

/** A stored version of the picture; of a video, its still. */
export const reportedImageUrl = (
	{ key, set }: Pick<ReportedImage, "key" | "set">,
	width: GalleryWidth
): string => `${GALLERY_MEDIA_BASE}/${set}/${width}/${key}.webp`;

/** The video file, or null for a still picture. */
export const reportedVideoUrl = ({
	key,
	set,
	video,
}: Pick<ReportedImage, "key" | "set" | "video">): string | null =>
	video ? `${GALLERY_MEDIA_BASE}/${set}/${galleryVideoFile(key)}` : null;

/** The page of the site it hangs on, with the picture open. */
export const reportedImageHref = ({
	key,
	map,
	set,
}: Pick<ReportedImage, "key" | "map" | "set">): string =>
	set === "history"
		? `/history?photo=${key}`
		: galleryPictureHref(
				{ map: map ?? null, place: set === "maps" ? "map" : "wall" },
				key
			);

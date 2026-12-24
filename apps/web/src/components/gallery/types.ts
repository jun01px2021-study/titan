// The picture walls /weare and /history (the old mini-sites weare.titan.tf
// and history.titan.tf). A picture is what the API sends.
import type { GalleryPicture, GallerySetId } from "@hype/contracts/gallery";

export type {
	GallerySetId,
	GalleryStoredSetId,
	GalleryWidth,
} from "@hype/contracts/gallery";

export type GalleryImage = GalleryPicture;

export interface GallerySet {
	/** Date of the oldest picture (ISO); null while the wall is empty. */
	from: string | null;
	id: GallerySetId;
	/** The pictures loaded so far, in any order. */
	images: GalleryImage[];
	/** Date of the newest picture (ISO); null while the wall is empty. */
	to: string | null;
	/** Every picture of the set, loaded or not. */
	total: number;
	/** Pictures per year ("2021" → 1574), for the year filter. */
	years: Record<string, number>;
}

export type GalleryOrder = "newest" | "oldest" | "shuffle";

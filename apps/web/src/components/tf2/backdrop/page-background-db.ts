// The copy of the page background this browser keeps: what the page draws
// from at once, and all there is while signed out or offline.

import { idbSlot } from "@/lib/idb-slot";

export interface SavedPicture {
	/** The account (user id) that has this picture too; absent: only here. */
	account?: string;
	blob: Blob;
	/** The account's validator of these bytes, once they came from there. */
	etag?: string;
	made: number;
}

export const pictureSlot = idbSlot<SavedPicture>({
	key: "current",
	name: "titan-page-background",
	store: "picture",
});

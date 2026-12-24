// A picture in an art contest (#404) stays with its entry: people voted for
// it, or are about to. Its player takes the entry back first. Staff can
// always remove a picture, which takes the entry out too (./staff.ts).
import { ArtContestEntryModel } from "@hype/db";

/** Does an entry that still stands show the upload `id` (32 hex digits)? */
export const shownInContest = async (id: string): Promise<boolean> =>
	(await ArtContestEntryModel.exists({ removedAt: null, uploadId: id })) !==
	null;

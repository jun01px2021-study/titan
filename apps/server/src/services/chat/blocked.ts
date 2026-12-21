// Chat lines by players the viewer blocked are left out of every read and of
// the live stream (#216). A block only hides: the lines stay for everyone
// else.
import { blockedSteamIdsOf } from "../social/block-checks";
import type { ChatActor } from "./emotes";
import type { ChatLiveRow } from "./live/hub";

/** The SteamID64s whose lines and typing a viewer does not see. */
export const hiddenAuthorsOf = async (
	viewer: Pick<ChatActor, "userId"> | null
): Promise<ReadonlySet<string>> =>
	new Set(await blockedSteamIdsOf(viewer?.userId));

/**
 * The lines a viewer sees. Cursors stay on the rows read (see `idOf`), so a
 * run of hidden lines is still paged past.
 */
export async function shownTo<Row extends Pick<ChatLiveRow, "steamId">>(
	rows: Row[],
	viewer: Pick<ChatActor, "userId"> | null
): Promise<Row[]> {
	const hidden = await hiddenAuthorsOf(viewer);
	return hidden.size > 0 ? rows.filter((r) => !hidden.has(r.steamId)) : rows;
}

/** The id of a row, for a cursor. */
export const idOf = (row: Pick<ChatLiveRow, "_id"> | undefined) =>
	row ? String(row._id) : null;

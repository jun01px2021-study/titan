import { type AppContext, currentUser } from "../../lib/http";
import { assertNotTradeBanned } from "../../services/core/trade-bans";
import { assertNotBanned } from "../chat/context";

/**
 * Posting, editing, bumping and commenting on the Trade Outpost: neither a
 * banned account nor one with a trade ban (#1695). Reports, bookmarks and
 * deleting their own post stay open.
 */
export async function assertMayPost(c: AppContext): Promise<void> {
	assertNotBanned(c);
	await assertNotTradeBanned({ userId: currentUser(c).id });
}

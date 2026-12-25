// The old address of the forum tag manager, which is a staff console page
// now (/admin/forum/tags, #1333). Kept for bookmarks and old links.
import { redirect } from "next/navigation";

import { canUse } from "@/config/admin-access";
import { getMe } from "@/lib/session";

/** Staff who may edit tags go on to the console page; anyone else lands on the forum, not a 404. */
export default async function ForumTagsRedirect() {
	const me = await getMe();
	redirect(canUse(me, "forumTags") ? "/admin/forum/tags" : "/forum");
}

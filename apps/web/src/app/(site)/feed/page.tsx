import { redirect } from "next/navigation";

import { NOINDEX } from "@/lib/seo";
import { getMe } from "@/lib/session";

export const metadata = NOINDEX;

/** /feed: the feed itself, which is Home, or /activity signed out. */
export default async function FeedIndexPage() {
	if (await getMe()) {
		redirect("/");
	}
	redirect("/activity");
}

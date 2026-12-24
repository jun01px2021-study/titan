import type { Me } from "@/lib/types";

import type { PreviewPlayer } from "./preview-profile";

/** Someone to show the page with before they signed in. */
const VISITOR: PreviewPlayer = {
	avatar: "",
	name: "Your name",
	steamId: "",
};

/** The player a preview shows: the member, else a visitor without a name. */
export function previewPlayerOf(me: Me | null | undefined): PreviewPlayer {
	const profile = me?.profile;
	return profile
		? {
				avatar: profile.avatar ?? "",
				name: profile.name,
				nameColor: profile.nameColor,
				steamId: profile.steamId,
			}
		: VISITOR;
}

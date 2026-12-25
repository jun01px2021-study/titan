// Tells staff that a screenshot or a video for the photo wall or a map's gallery waits
// for them: a card in the staff tickets channel on Discord
// (../support/discord.ts), the same place as a new ticket. It links to the review page and never carries the picture:
// nothing a player sent in leaves the site before staff accept it.
import type { GallerySubmission } from "@hype/contracts/gallery-submissions-schemas";

import { loadProfileCards } from "../core/user-cards";
import {
	alertStaff,
	DISCORD_COLORS,
	type StaffAlert,
} from "../support/discord";

export const GALLERY_REVIEW_HREF = "/admin/gallery";

export const submissionAlert = (
	submission: Pick<GallerySubmission, "map" | "year"> &
		Partial<Pick<GallerySubmission, "place" | "video">>,
	playerName: string
): StaffAlert => ({
	color: DISCORD_COLORS.created,
	description: [
		`Year ${submission.year}`,
		...(submission.map ? [`Map ${submission.map}`] : []),
	].join(". "),
	path: GALLERY_REVIEW_HREF,
	title: `New ${submission.video ? "video" : "screenshot"} for ${submission.place === "map" ? "a map's gallery" : "the photo wall"} from ${playerName}`,
});

/** Call it once the file is kept. Never throws: the post is in either way. */
export async function alertNewSubmission(
	submission: GallerySubmission,
	userId: string
): Promise<void> {
	try {
		const card = (await loadProfileCards([userId])).get(userId);
		alertStaff(submissionAlert(submission, card?.name || "a player"));
	} catch {
		// The queue and its count in the staff menu show it too.
	}
}

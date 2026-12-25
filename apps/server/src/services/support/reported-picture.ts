// A reported gallery picture for the report's page on the staff console
// (#2062): the picture, who sent it in, and whether this staff member may take
// it down. Its own action, not that of the staff lists
// (routes/gallery-picture-take-down.ts), for those who review the gallery.
import type { ReportedItem } from "@hype/contracts/admin-reports";
import { GallerySubmissionModel } from "@hype/db";
import { createdIsoOf, isoOrNull } from "@hype/db/lib/created-at";

import { mayUse } from "../core/staff-access";
import {
	type ReportedImage,
	reportedImage,
	reportedImageHref,
	reportedImageUrl,
	reportedVideoUrl,
} from "../gallery/reported";
import {
	loadPeople,
	type StaffModerator,
	toAuthor,
	toPerson,
} from "../staff-content/shared";
import type { ObjectIdType } from "./mongo";

const PLACE = {
	history: "Titan history wall",
	maps: "Map gallery",
	weare: "We Are Titan wall",
} as const;

/** Who sent it in, also when they asked not to be named on the site. */
async function senderOf(image: ReportedImage): Promise<ObjectIdType | null> {
	if (image.credit?.userId) {
		return image.credit.userId;
	}
	const sent = await GallerySubmissionModel.findOne(
		{ galleryImageId: image._id, status: "accepted" },
		{ userId: 1 }
	).lean<{ userId: ObjectIdType } | null>();
	return sent?.userId ?? null;
}

/** The picture `id` ("<set>-<key>"), or null when its row is gone. */
export async function pictureItem(
	id: string,
	actor: StaffModerator
): Promise<ReportedItem | null> {
	const image = await reportedImage(id);
	if (!image) {
		return null;
	}
	const [sender, mayRemove] = await Promise.all([
		senderOf(image),
		mayUse(actor.role, "gallery"),
	]);
	const people = await loadPeople([sender, image.hiddenBy]);
	const hidden = image.hidden === true;
	const video = reportedVideoUrl(image);
	return {
		author: sender ? toAuthor(people, sender) : null,
		can: { remove: mayRemove && !hidden, restore: false },
		createdAt: createdIsoOf(image),
		// A hidden picture does not open on the site.
		href: hidden ? null : reportedImageHref(image),
		id,
		picture: {
			height: image.height,
			url: reportedImageUrl(image, 960),
			...(video ? { video } : {}),
			width: image.width,
		},
		removalReason: null,
		removedAt: hidden ? isoOrNull(image.hiddenAt) : null,
		removedBy: hidden ? toPerson(people, image.hiddenBy) : null,
		staffKind: null,
		state: hidden ? "removedByStaff" : "visible",
		status: null,
		text: image.caption ?? null,
		title:
			image.set === "maps" && image.map
				? `Gallery of ${image.map}`
				: PLACE[image.set],
	};
}

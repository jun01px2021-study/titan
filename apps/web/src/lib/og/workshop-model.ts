/**
 * The share cards of a workshop submission and a workshop collection (#435):
 * the picture, the maker and the votes. Only accepted work is shown: one that
 * waits for review, was sent back, closed or deleted has no card. Pure;
 * load-workshop.ts reads the data.
 */
import { plainText } from "@hype/contracts/colour-codes";
import { htmlToPlainText } from "@hype/contracts/html-text";
import type { WorkshopDetail } from "@hype/contracts/workshop";
import type { CollectionDetail } from "@hype/contracts/workshop-social";

import { itemImageUrl } from "@/lib/items";
import {
	article,
	isHiddenCollection,
	makerName,
	missionFacts,
	sentences,
	someNames,
	submissionKind,
	visibleItems,
} from "@/lib/seo-schema-workshop";

import type { DetailArt, DetailCardModel } from "./detail-card";
import { GRID_MAX } from "./detail-layout";
import { clampText, countOf, formatCount } from "./text";

const TITLE_MAX = 90;
const TEXT_MAX = 200;

/** The submission's own picture, else the item's, else the Titan mark. */
function submissionArt({ images, submission }: WorkshopDetail): DetailArt {
	const src = submission.thumbnail || images[0]?.url;
	if (src) {
		return { kind: "cover", src };
	}
	const item = submission.itemImage || submission.weaponImage;
	return item
		? { kind: "item", src: itemImageUrl(item) }
		: { kind: "cover", src: null };
}

/** The card of a submission; null unless staff or the vote accepted it. */
export function submissionCard(detail: WorkshopDetail): DetailCardModel | null {
	const { favouriteCount, rating, submission, upvotes } = detail;
	if (submission.deleted || submission.result !== "accepted") {
		return null;
	}
	const title = clampText(plainText(submission.title), TITLE_MAX);
	const kind = submissionKind(detail);
	const maker = makerName(submission.author);
	const facts = [
		...(upvotes > 0 ? [{ label: "Upvotes", value: formatCount(upvotes) }] : []),
		...(rating.enough
			? [{ label: "Voted up", value: `${rating.percentage}%` }]
			: []),
		...(favouriteCount > 0
			? [{ label: "Favourites", value: formatCount(favouriteCount) }]
			: []),
	];
	const votes = upvotes > 0 ? ` with ${countOf(upvotes, "upvote")}` : "";
	return {
		alt: `${title}, ${article(kind)}${maker ? ` by ${maker}` : ""} in the workshop${votes} on titan.tf.`,
		art: submissionArt(detail),
		facts,
		kind: `Workshop: ${kind}`,
		person: maker
			? { avatar: submission.author.avatar || null, name: maker }
			: null,
		text:
			clampText(
				sentences(
					missionFacts(detail),
					htmlToPlainText(submission.descriptionHtml)
				),
				TEXT_MAX
			) || null,
		title,
	};
}

/**
 * The card of a collection: its accepted submissions. Null for an unlisted
 * one and for one with nothing accepted in it.
 */
export function collectionCard(
	detail: CollectionDetail
): DetailCardModel | null {
	const { collection } = detail;
	const accepted = visibleItems(detail).filter(
		(item) => !item.deleted && item.result === "accepted"
	);
	if (isHiddenCollection(detail) || accepted.length === 0) {
		return null;
	}
	const title = clampText(plainText(collection.title), TITLE_MAX);
	const maker = makerName(collection.author);
	const count = countOf(accepted.length, "submission");
	const pictures = accepted.flatMap((item) =>
		item.thumbnail ? [{ src: item.thumbnail }] : []
	);
	return {
		alt: `${title}, a workshop collection${maker ? ` by ${maker}` : ""} with ${count} on titan.tf.`,
		art:
			pictures.length > 0
				? { items: pictures.slice(0, GRID_MAX), kind: "items" }
				: { kind: "cover", src: null },
		facts: [
			{ label: "Submissions", value: formatCount(accepted.length) },
			...(collection.favouriteCount > 0
				? [
						{
							label: "Favourites",
							value: formatCount(collection.favouriteCount),
						},
					]
				: []),
		],
		kind: "Workshop collection",
		person: maker
			? { avatar: collection.author.avatar || null, name: maker }
			: null,
		text: clampText(
			htmlToPlainText(collection.descriptionHtml) ||
				`Holds ${someNames(accepted.map((item) => plainText(item.title)))}.`,
			TEXT_MAX
		),
		title,
	};
}

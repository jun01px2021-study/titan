// The staff side of community blog posts (#232), at /admin/writers: what
// writers sent in, and the decision. A draft that was not sent is its writer's
// own business and never shows here.
//
// Publishing copies the text into a blog post under the writer's name
// (./blog.ts insertBlog) in the same transaction that closes the draft, so a
// draft becomes one post at most and the writer has no way back to it.
import {
	type BlogDraftStaffStatus,
	blogDraftHref,
	BLOG_DRAFT_ERROR_CODES as CODES,
} from "@hype/contracts/blog-drafts";
import type {
	StaffBlogDraft,
	StaffBlogDraftPage,
	StaffBlogDraftRow,
} from "@hype/contracts/blog-drafts-schemas";
import { BlogDraftModel, mongoose } from "@hype/db";
import { cursorFilter, cursorPage } from "@hype/db/lib/pagination";
import { withTransaction } from "@hype/db/lib/tx";

import { logStaffAction, type StaffActor } from "../admin/logs";
import { renderContentMarkdown } from "../core/format";
import { notify } from "../core/notifications";
import { loadProfileCards, type ProfileCard } from "../core/user-cards";
import { announcePublished } from "./announce";
import { insertBlog, patchIdFromNumber } from "./blog";
import { type DraftDoc, draftNotFound } from "./blog-drafts";
import { toPerson } from "./blog-writers";
import { SocialError } from "./errors";

/** A draft its writer sent in: it has a time and a status staff may see. */
type SentDoc = DraftDoc & { status: BlogDraftStaffStatus; submittedAt: Date };

/** Posts waiting for a decision, for the staff queue counts. */
export const countWaitingWriterPosts = (): Promise<number> =>
	BlogDraftModel.countDocuments({ status: "review" }).exec();

const loadPeople = (docs: SentDoc[]) =>
	loadProfileCards(docs.flatMap((doc) => [doc.authorId, doc.decidedById]));

function toRow(
	doc: SentDoc,
	cards: Map<string, ProfileCard>
): StaffBlogDraftRow {
	const author = String(doc.authorId);
	const decider = doc.decidedById ? String(doc.decidedById) : null;
	return {
		author: toPerson(author, cards.get(author)),
		blogPostId: doc.blogPostId ? String(doc.blogPostId) : null,
		decidedAt: doc.decidedAt?.toISOString() ?? null,
		decidedBy: decider ? toPerson(decider, cards.get(decider)) : null,
		id: String(doc._id),
		rejectReason: doc.rejectReason,
		status: doc.status,
		submittedAt: doc.submittedAt.toISOString(),
		title: doc.title,
	};
}

/** Waiting: first come, first served. Decided: newest decision first. */
export async function listSentDrafts({
	cursor,
	limit,
	status,
}: {
	cursor?: string;
	limit: number;
	status: BlogDraftStaffStatus;
}): Promise<StaffBlogDraftPage> {
	const waiting = status === "review";
	const field = waiting ? "submittedAt" : "decidedAt";
	const direction = waiting ? 1 : -1;
	const docs = await BlogDraftModel.find({
		status,
		...cursorFilter(cursor, field, direction),
	})
		.sort({ [field]: direction, _id: direction })
		.limit(limit + 1)
		.select("-banner -content -patchNumber")
		.lean<SentDoc[]>();
	const page = cursorPage(docs, limit, (doc) => ({
		id: doc._id,
		v: doc[field] ?? doc.submittedAt,
	}));
	const cards = await loadPeople(page.items);
	return {
		items: page.items.map((doc) => toRow(doc, cards)),
		nextCursor: page.nextCursor,
	};
}

/** The text of a post while it waits; 404 once it is decided or taken back. */
export async function getWaitingDraft(id: string): Promise<StaffBlogDraft> {
	const doc = await BlogDraftModel.findOne({
		_id: id,
		status: "review",
	}).lean<SentDoc>();
	if (!doc) {
		throw draftNotFound();
	}
	return {
		...toRow(doc, await loadPeople([doc])),
		banner: doc.banner,
		html: renderContentMarkdown(doc.content),
		patchNumber: doc.patchNumber,
	};
}

/**
 * Closes the version of `submittedAt` for good, or 409: someone else decided,
 * or the writer took it back (and maybe sent another text) in the meantime.
 */
async function claim(
	actor: StaffActor,
	id: string,
	submittedAt: string,
	set: { rejectReason?: string; status: BlogDraftStaffStatus },
	session: mongoose.ClientSession
): Promise<SentDoc> {
	const now = new Date();
	const doc = await BlogDraftModel.findOneAndUpdate(
		{ _id: id, status: "review", submittedAt: new Date(submittedAt) },
		{ $set: { ...set, decidedAt: now, decidedById: actor.id, updatedAt: now } },
		{ returnDocument: "after", session }
	).lean<SentDoc>();
	if (!doc) {
		throw new SocialError(
			409,
			CODES.notWaiting,
			"This post was decided, taken back or sent again. Load the list again."
		);
	}
	return doc;
}

/** 404 for a draft that does not exist or was never sent. */
async function sentDraft(id: string): Promise<DraftDoc> {
	const doc = await BlogDraftModel.findOne({
		_id: id,
		status: { $ne: "draft" },
	}).lean<DraftDoc>();
	if (!doc) {
		throw draftNotFound();
	}
	return doc;
}

/** Puts it on the blog under the writer's name. Returns the post's id. */
export async function publishDraft(
	actor: StaffActor,
	id: string,
	submittedAt: string
): Promise<string> {
	const { patchNumber } = await sentDraft(id);
	const patchId = await patchIdFromNumber(patchNumber);
	const postId = await withTransaction(async (session) => {
		const doc = await claim(
			actor,
			id,
			submittedAt,
			{ status: "published" },
			session
		);
		const blogId = await insertBlog(
			{ id: String(doc.authorId), steamId: doc.authorSteamId },
			{
				banner: doc.banner,
				content: doc.content,
				pinned: false,
				title: doc.title,
				visible: true,
			},
			patchId,
			session
		);
		await BlogDraftModel.updateOne(
			{ _id: doc._id },
			{ $set: { blogPostId: new mongoose.Types.ObjectId(blogId) } },
			{ session }
		);
		await logStaffAction(
			actor,
			`published the blog post "${doc.title}" (${blogId}) by writer ${doc.authorSteamId}`,
			{ session }
		);
		await notify(
			{
				category: "system",
				href: `/blog/${blogId}`,
				message: `Your post "${doc.title}" is on the blog.`,
				payload: { draftId: id },
				recipientId: doc.authorId,
				title: "Your blog post is published",
				type: "blog.draft_published",
			},
			session
		);
		return blogId;
	});
	await announcePublished(postId);
	return postId;
}

/** Turns it down. The writer reads the reason and can change and resend it. */
export async function rejectDraft(
	actor: StaffActor,
	id: string,
	{ reason, submittedAt }: { reason: string; submittedAt: string }
): Promise<void> {
	await sentDraft(id);
	await withTransaction(async (session) => {
		const doc = await claim(
			actor,
			id,
			submittedAt,
			{ rejectReason: reason, status: "rejected" },
			session
		);
		await logStaffAction(
			actor,
			`turned down the blog post "${doc.title}" by writer ${doc.authorSteamId}. Reason: ${reason}`,
			{ session }
		);
		await notify(
			{
				category: "system",
				href: blogDraftHref(id),
				message: `Your post "${doc.title}" was not published. Reason: ${reason}`,
				payload: { draftId: id },
				recipientId: doc.authorId,
				title: "Blog post not published",
				type: "blog.draft_rejected",
			},
			session
		);
	});
}

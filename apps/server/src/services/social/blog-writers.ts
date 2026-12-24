// Who has the community writer role (#232). It is a record of its own, not a
// site role: a writer has no staff right at all, and only the routes of
// ./blog-drafts.ts ask for it.
import {
	BLOG_DRAFTS_HREF,
	BLOG_DRAFT_ERROR_CODES as CODES,
} from "@hype/contracts/blog-drafts";
import type {
	BlogDraftPerson,
	BlogWriterList,
} from "@hype/contracts/blog-drafts-schemas";
import { BlogWriterModel, type mongoose, ProfileModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { logStaffAction, type StaffActor } from "../admin/logs";
import { notify } from "../core/notifications";
import { loadProfileCards, type ProfileCard } from "../core/user-cards";
import { SocialError, socialNotFound } from "./errors";

type ObjectId = mongoose.Types.ObjectId;

const LIST_MAX = 200;

/** A player as the staff lists show them. */
export const toPerson = (
	id: string,
	card: ProfileCard | undefined
): BlogDraftPerson => ({
	avatar: card?.avatar ?? "",
	id,
	name: card?.name || "Unknown player",
	steamId: card?.steamId ?? "",
});

export async function isBlogWriter(userId: string): Promise<boolean> {
	return Boolean(await BlogWriterModel.exists({ userId }));
}

/** 403 for everyone without the role, staff included. */
export async function assertBlogWriter(userId: string): Promise<void> {
	if (!(await isBlogWriter(userId))) {
		throw new SocialError(
			403,
			CODES.notAWriter,
			"Only writers can write blog posts."
		);
	}
}

/** Everyone with the role, newest first. */
export async function listBlogWriters(): Promise<BlogWriterList> {
	const rows = await BlogWriterModel.find({})
		.sort({ createdAt: -1, _id: -1 })
		.limit(LIST_MAX)
		.lean<{ createdAt: Date; grantedById?: ObjectId; userId: ObjectId }[]>();
	const cards = await loadProfileCards(
		rows.flatMap((row) => [row.userId, row.grantedById])
	);
	return {
		items: rows.map((row) => {
			const userId = String(row.userId);
			const granter = row.grantedById ? String(row.grantedById) : null;
			return {
				createdAt: row.createdAt.toISOString(),
				grantedBy: granter ? toPerson(granter, cards.get(granter)) : null,
				user: toPerson(userId, cards.get(userId)),
			};
		}),
	};
}

/** Gives a player the role. Nothing changes when they have it already. */
export async function addBlogWriter(
	actor: StaffActor,
	userId: string
): Promise<void> {
	const profile = await ProfileModel.findOne({ userId })
		.select("name steamId")
		.lean<{ name?: string; steamId: string }>();
	if (!profile) {
		throw new SocialError(404, CODES.playerNotFound, "Player not found");
	}
	await withTransaction(async (session) => {
		const before = await BlogWriterModel.findOneAndUpdate(
			{ userId },
			{ $setOnInsert: { grantedById: actor.id, steamId: profile.steamId } },
			{ returnDocument: "before", session, upsert: true }
		).lean();
		if (before) {
			return;
		}
		await logStaffAction(
			actor,
			`gave ${profile.name || userId} (${profile.steamId}) the writer role`,
			{ session }
		);
		await notify(
			{
				category: "system",
				href: BLOG_DRAFTS_HREF,
				message:
					"You can now write posts for the blog. Staff read each one before it goes online.",
				recipientId: userId,
				title: "You are a writer now",
				type: "blog.writer_added",
			},
			session
		);
	});
}

/**
 * Takes the role away. Their drafts stay theirs to read, posts already sent
 * stay in the review queue, and published posts keep their name.
 */
export async function removeBlogWriter(
	actor: StaffActor,
	userId: string
): Promise<void> {
	await withTransaction(async (session) => {
		const row = await BlogWriterModel.findOneAndDelete(
			{ userId },
			{ session }
		).lean<{ steamId: string }>();
		if (!row) {
			throw socialNotFound("This player is not a writer");
		}
		const card = (await loadProfileCards([userId], { session })).get(userId);
		await logStaffAction(
			actor,
			`took the writer role from ${card?.name || userId} (${row.steamId})`,
			{ session }
		);
		await notify(
			{
				category: "system",
				href: BLOG_DRAFTS_HREF,
				message:
					"You can no longer write posts for the blog. You can still read your drafts.",
				recipientId: userId,
				title: "You are no longer a writer",
				type: "blog.writer_removed",
			},
			session
		);
	});
}

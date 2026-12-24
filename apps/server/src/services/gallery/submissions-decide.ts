// Screenshot submissions, the staff side: accept onto the weare wall or into
// the gallery of a map (./submissions-place.ts), reject with a reason. Every
// decision is final, written to the staff log and sent to the player as a
// notification in the same transaction. After it commits, the decision pays the staff member admin XP once (#1164).
//
// Accept: claim the row (pending → accepting, with a lease), write the
// wall's files to the public bucket in the gallery layout
// (galleryObjectKeys: every width as WebP plus the original), add the
// GalleryImage (idempotent per key), then mark it accepted. A failure on
// the way puts the row back to pending; a crashed accept is retaken once
// its lease is stale. Reject: pending → rejected, then the pending file is
// deleted.
import {
	GALLERY_SUBMISSION_ERROR_CODES as CODES,
	GALLERY_REJECT_REASONS,
	type GalleryRejectReason,
} from "@hype/contracts/gallery-submissions";
import { GalleryImageModel, GallerySubmissionModel, mongoose } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { logStaffAction, type StaffActor } from "../admin/logs";
import { adminXpForGallery } from "../admin-xp/hooks-site";
import { notify } from "../core/notifications";
import { loadProfileCards } from "../core/user-cards";
import { shareThings } from "../social/moment-events-site";
import { addGalleryImage, galleryObjectKeys } from "./images";
import { closed, type SubmissionRow, submissionNotFound } from "./submissions";
import {
	averageColor,
	GallerySubmissionError,
	wallWidths,
} from "./submissions-picture";
import {
	mapForPlace,
	placeOf,
	setOfPlace,
	wordsFor,
} from "./submissions-place";
import { pendingKey, submissionStores } from "./submissions-storage";
import { wallDate, wallFileName, yearOfRow } from "./submissions-year";

/** How long an accept may run before another staff member may retake it. */
export const ACCEPT_LEASE_MS = 5 * 60_000;

export const NOTIFY_TYPES = {
	accepted: "gallery.submission_accepted",
	rejected: "gallery.submission_rejected",
} as const;

/** Why a row could not be claimed: gone (404) or decided already (409). */
async function notClaimable(id: string): Promise<GallerySubmissionError> {
	const row = await GallerySubmissionModel.findById(id, {
		status: 1,
		storedAt: 1,
	}).lean<Pick<SubmissionRow, "status" | "storedAt">>();
	if (!row?.storedAt) {
		return submissionNotFound();
	}
	const what =
		row.status === "accepting"
			? "is being accepted right now"
			: `was already ${row.status}`;
	return new GallerySubmissionError(
		409,
		CODES.alreadyDecided,
		`This screenshot ${what}.`
	);
}

/** A decision pays the staff member admin XP once (never throws, #1164). */
const decisionXp = (
	staff: StaffActor,
	row: SubmissionRow,
	decision: "accepted" | "rejected"
) =>
	adminXpForGallery({
		decision,
		player: { steamId: row.steamId, userId: row.userId },
		staffId: staff.id,
		submissionId: String(row._id),
	});

const asObjectId = (id: string) => {
	if (!mongoose.Types.ObjectId.isValid(id)) {
		throw submissionNotFound();
	}
	return new mongoose.Types.ObjectId(id);
};

export interface AcceptEdits {
	/** undefined keeps the player's text, null clears it. */
	caption?: string | null;
	map?: string | null;
	/** undefined keeps the player's choice. */
	showName?: boolean;
	/** undefined keeps the player's year. */
	year?: number;
}

const pick = (edit: string | null | undefined, kept?: string | null) =>
	(edit === undefined ? kept : edit) || undefined;

/** Puts a pending screenshot on the weare wall or in its map's gallery. */
export async function acceptSubmission(
	staff: StaffActor,
	id: string,
	edits: AcceptEdits = {},
	now = new Date()
): Promise<SubmissionRow> {
	const stores = submissionStores();
	if (!stores) {
		throw closed();
	}
	const _id = asObjectId(id);
	const claimed = await GallerySubmissionModel.findOneAndUpdate(
		{
			$or: [
				{ status: "pending" },
				{
					claimedAt: { $lt: new Date(now.getTime() - ACCEPT_LEASE_MS) },
					status: "accepting",
				},
			],
			_id,
			storedAt: { $ne: null },
		},
		{ $set: { claimedAt: now, status: "accepting" } },
		{ returnDocument: "after" }
	).lean<SubmissionRow & { claimedAt: Date }>();
	if (!claimed) {
		throw await notClaimable(id);
	}
	const lease = {
		_id,
		claimedAt: claimed.claimedAt,
		status: "accepting" as const,
	};
	const place = placeOf(claimed);
	const set = setOfPlace(place);
	// The gallery row this run added, taken back if the accept fails after it.
	let added: string | null = null;
	try {
		const map = await mapForPlace(place, pick(edits.map, claimed.map));
		const webp = await stores.pending.get(pendingKey(id));
		if (!webp) {
			throw new GallerySubmissionError(
				410,
				CODES.fileGone,
				"The file is gone (pending files are deleted after 7 days). Reject it instead."
			);
		}
		const keys = galleryObjectKeys(set, claimed.galleryKey, "webp");
		const widths = await wallWidths(webp);
		await Promise.all([
			...widths.map((w) =>
				stores.media.put(keys.widths[w.width as 480], w.bytes, {
					contentType: "image/webp",
				})
			),
			stores.media.put(keys.original, webp, { contentType: "image/webp" }),
		]);
		const userId = String(claimed.userId);
		const card = (await loadProfileCards([userId])).get(userId);
		const caption = pick(edits.caption, claimed.caption);
		const showName = edits.showName ?? claimed.showName !== false;
		const year = edits.year ?? yearOfRow(claimed);
		const words = wordsFor({ map, place });
		const image = await addGalleryImage({
			caption,
			color: await averageColor(webp),
			credit: showName
				? {
						name: card?.name || "Titan player",
						steamId: claimed.steamId ?? card?.steamId ?? undefined,
						userId,
					}
				: undefined,
			ext: "webp",
			height: claimed.height,
			key: claimed.galleryKey,
			map,
			name: wallFileName(claimed, year),
			set,
			size: webp.length,
			source: "submission",
			width: claimed.width,
			...wallDate(claimed, year, now),
		});
		added = image.created ? image.id : null;
		const row = await withTransaction(async (session) => {
			const done = await GallerySubmissionModel.findOneAndUpdate(
				lease,
				{
					$set: {
						caption: caption ?? null,
						decidedAt: new Date(),
						decidedById: new mongoose.Types.ObjectId(staff.id),
						galleryImageId: new mongoose.Types.ObjectId(image.id),
						map: map ?? null,
						showName,
						status: "accepted",
						year,
					},
					$unset: { claimedAt: 1 },
				},
				{ returnDocument: "after", session }
			).lean<SubmissionRow>();
			if (!done) {
				throw await notClaimable(id);
			}
			await logStaffAction(
				staff,
				`accepted screenshot submission ${id} by ${card?.name || userId} (${claimed.steamId ?? userId}) ${words.onto} as ${claimed.galleryKey}`,
				{ session }
			);
			await notify(
				{
					category: "system",
					...words.accepted,
					payload: { submissionId: id },
					recipientId: claimed.userId,
					title: "Screenshot accepted",
					type: NOTIFY_TYPES.accepted,
				},
				session
			);
			// Only a picture that names its player on the wall (#1739).
			if (showName && place === "wall") {
				await shareThings(
					"screenshot_shared",
					claimed.userId,
					[{ id: claimed.galleryKey, name: caption || map || "Screenshot" }],
					{ session }
				);
			}
			return done;
		});
		// Public now; the pending copy has done its job.
		await stores.pending.delete(pendingKey(id)).catch(() => undefined);
		await decisionXp(staff, row, "accepted");
		return row;
	} catch (error) {
		const { modifiedCount } = await GallerySubmissionModel.updateOne(lease, {
			$set: { status: "pending" },
			$unset: { claimedAt: 1 },
		});
		// Still ours, so nobody else accepted it: nothing undecided may stay on
		// a public page.
		if (modifiedCount === 1 && added) {
			await GalleryImageModel.deleteOne({ _id: added });
		}
		throw error;
	}
}

export interface RejectInput {
	note?: string;
	reason: GalleryRejectReason;
}

/** Turns a pending screenshot down and deletes its file. */
export async function rejectSubmission(
	staff: StaffActor,
	id: string,
	input: RejectInput
): Promise<SubmissionRow> {
	const stores = submissionStores();
	if (!stores) {
		throw closed();
	}
	const _id = asObjectId(id);
	const label = GALLERY_REJECT_REASONS[input.reason];
	const said = input.note ? `${label}: ${input.note}` : label;
	const row = await withTransaction(async (session) => {
		const done = await GallerySubmissionModel.findOneAndUpdate(
			{ _id, status: "pending", storedAt: { $ne: null } },
			{
				$set: {
					decidedAt: new Date(),
					decidedById: new mongoose.Types.ObjectId(staff.id),
					rejectNote: input.note ?? null,
					rejectReason: input.reason,
					status: "rejected",
				},
			},
			{ returnDocument: "after", session }
		).lean<SubmissionRow>();
		if (!done) {
			throw await notClaimable(id);
		}
		await logStaffAction(
			staff,
			`rejected screenshot submission ${id} by ${done.steamId ?? String(done.userId)}. Reason: ${said}`,
			{ session }
		);
		const { href, message } = wordsFor(done).rejected;
		await notify(
			{
				category: "system",
				href,
				message: `${message} Reason: ${said}`,
				payload: { submissionId: id },
				recipientId: done.userId,
				title: "Screenshot not accepted",
				type: NOTIFY_TYPES.rejected,
			},
			session
		);
		return done;
	});
	// The bucket's 7-day rule deletes it anyway when this fails.
	await stores.pending.delete(pendingKey(id)).catch(() => undefined);
	await decisionXp(staff, row, "rejected");
	return row;
}

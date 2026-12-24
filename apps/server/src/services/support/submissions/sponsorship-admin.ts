// Staff writes on creator sponsorships (/admin/sponsorships, #1363): add one
// on a sponsor's behalf (it opens the conversation like their own request
// would), edit it, delete it. Every write is in the staff log. Approving
// stays the review action (./sponsorship-review.ts): it gives the creator tag.
import {
	SPONSORSHIP_TICKET_CATEGORY,
	type SponsorshipCreateInput,
	type SponsorshipDetail,
	type SponsorshipUpdateInput,
} from "@hype/contracts/admin-sponsorships";
import { SponsorshipRequestModel, TICKET_STATUS, UserModel } from "@hype/db";
import { tryToSteamId64 } from "@hype/db/lib/steamid";
import { withTransaction } from "@hype/db/lib/tx";

import { logStaffAction, type StaffActor } from "../../admin/logs";
import { parseCreatorHandle } from "../../game/players-chat/creator";
import { storeOfId } from "../cases";
import { SupportError, supportConflict, supportNotFound } from "../errors";
import type { ObjectIdType } from "../mongo";
import { openTicket } from "../tickets";
import {
	getSponsorship,
	type RequestDoc,
	readStatus,
} from "./sponsorship-list";
import { normalizeYoutubeLink } from "./sponsorships";

type Viewer = StaffActor & { role: string };

const subjectOf = (link: string) => `YouTube Sponsorship (${link})`;

function youtubeLink(raw: string): string {
	const link = normalizeYoutubeLink(raw);
	if (!link) {
		throw new SupportError(
			400,
			"INVALID_LINK",
			"Enter a link to a YouTube video."
		);
	}
	return link;
}

/** One payout per video: no other sponsorship may hold the link. */
async function assertLinkFree(link: string, except?: ObjectIdType) {
	const taken = await SponsorshipRequestModel.exists(
		except ? { _id: { $ne: except }, link } : { link }
	);
	if (taken) {
		throw supportConflict(
			"ALREADY_REQUESTED",
			"A sponsorship has already been requested for this video."
		);
	}
}

/** POST /api/admin/sponsorships: a sponsorship on the sponsor's behalf. */
export async function createSponsorship(
	actor: Viewer,
	input: SponsorshipCreateInput
): Promise<SponsorshipDetail> {
	const steamId = tryToSteamId64(input.steamId);
	const sponsor = steamId
		? await UserModel.findOne({ steamId }, { name: 1, steamId: 1 })
				.lean<{ _id: ObjectIdType; name?: string; steamId?: string }>()
				.exec()
		: null;
	if (!(sponsor && steamId)) {
		throw supportNotFound("No player with this SteamID.");
	}
	const link = youtubeLink(input.link);
	const youtubeHandle = parseCreatorHandle(input.youtubeHandle);
	await assertLinkFree(link);
	const name = sponsor.name ?? "Unknown";
	const id = await withTransaction(async (session) => {
		const ticket = await openTicket({
			actor: { name, role: "user", steamId, userId: String(sponsor._id) },
			category: SPONSORSHIP_TICKET_CATEGORY,
			message: `**Link**\n\n${link}\n \n**YouTube channel**\n\n@${youtubeHandle}\n \n**Description**\n\n${input.description || "(none)"}\n \n_Added by ${actor.name} on the sponsor's behalf._`,
			ref: { id: link, type: "sponsorship" },
			session,
			subject: subjectOf(link),
		});
		const [doc] = await SponsorshipRequestModel.create(
			[
				{
					addedBy: actor.id,
					description: input.description,
					link,
					platform: "youtube",
					rewardGems: input.rewardGems ?? null,
					server: input.server ?? "",
					steamId,
					ticketId: ticket._id,
					type: subjectOf(link),
					userId: sponsor._id,
					youtubeHandle,
				},
			],
			{ session }
		);
		if (!doc) {
			throw new Error("sponsorship insert failed");
		}
		await logStaffAction(
			actor,
			`added sponsorship ${doc._id} for "${name}" <${steamId}> (${link})`,
			{ session }
		);
		return String(doc._id);
	});
	return await getSponsorship(id, actor.role);
}

async function loadRequest(id: string): Promise<RequestDoc> {
	const doc = await SponsorshipRequestModel.findById(id)
		.lean<RequestDoc>()
		.exec();
	if (!doc) {
		throw supportNotFound("This sponsorship does not exist.");
	}
	return doc;
}

/** The `$set` of an edit and the names of the fields it changes. */
export function sponsorshipChanges(
	current: RequestDoc,
	input: SponsorshipUpdateInput
): { changed: string[]; set: Record<string, unknown> } {
	const set: Record<string, unknown> = {};
	if (input.status !== undefined) {
		if (readStatus(current.status) === "approved") {
			throw supportConflict(
				"SPONSORSHIP_APPROVED",
				"This sponsorship is approved; its status no longer changes here."
			);
		}
		set.status = input.status;
	}
	if (input.link !== undefined) {
		const link = youtubeLink(input.link);
		if (link !== current.link) {
			set.link = link;
			set.type = subjectOf(link);
		}
	}
	if (input.youtubeHandle !== undefined) {
		set.youtubeHandle = parseCreatorHandle(input.youtubeHandle);
	}
	if (input.description !== undefined) {
		set.description = input.description;
	}
	if (input.server !== undefined) {
		set.server = input.server;
	}
	if (input.rewardGems !== undefined) {
		set.rewardGems = input.rewardGems;
	}
	const before = current as unknown as Record<string, unknown>;
	const changed = Object.keys(set).filter(
		(key) => key !== "type" && before[key] !== set[key]
	);
	return { changed, set };
}

/** PATCH /api/admin/sponsorships/:id. */
export async function updateSponsorship(
	id: string,
	actor: Viewer,
	input: SponsorshipUpdateInput
): Promise<SponsorshipDetail> {
	const current = await loadRequest(id);
	const { changed, set } = sponsorshipChanges(current, input);
	if (typeof set.link === "string") {
		await assertLinkFree(set.link, current._id);
	}
	if (changed.length > 0) {
		await withTransaction(async (session) => {
			await SponsorshipRequestModel.updateOne(
				{ _id: current._id },
				{ $set: set },
				{ session }
			);
			await logStaffAction(
				actor,
				`edited sponsorship ${id} (${changed.join(", ")})`,
				{ session }
			);
		});
	}
	return await getSponsorship(id, actor.role);
}

/**
 * DELETE /api/admin/sponsorships/:id: the sponsorship goes; its conversation
 * stays, closed. A creator tag it gave stays (the player's
 * page edits that).
 */
export async function deleteSponsorship(
	id: string,
	actor: Viewer,
	reason: string
): Promise<{ ok: true }> {
	const current = await loadRequest(id);
	await withTransaction(async (session) => {
		await SponsorshipRequestModel.deleteOne({ _id: current._id }, { session });
		const { records } = await storeOfId(current.ticketId, session);
		await records.updateOne(
			{ _id: current.ticketId, status: { $ne: TICKET_STATUS.closed } },
			{ $set: { status: TICKET_STATUS.closed } },
			{ session }
		);
		await logStaffAction(
			actor,
			`deleted sponsorship ${id} (${current.link ?? "no link"}): ${reason}`,
			{ session }
		);
	});
	return { ok: true };
}

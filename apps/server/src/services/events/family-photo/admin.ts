// Staff side of the Titan Family Photo (#385): the server the photos are
// taken on, a weekend on another date, and taking one off the calendar.
// Every change is in the staff log.
import type {
	FamilyPhoto,
	FamilyPhotoServerInput,
	FamilyPhotoStart,
	StaffFamilyPhotos,
} from "@hype/contracts/family-photo";
import {
	EventModel,
	FAMILY_PHOTO_SETTINGS_KEY,
	FamilyPhotoModel,
	FamilyPhotoSettingsModel,
	GameServerModel,
	mongoose,
	VoteModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { badRequest, conflict, notFound } from "../../../lib/errors";
import { logStaffAction, type StaffActor } from "../../admin/logs";
import { liveRowOf } from "../../servers/live-state/read";
import { DAY_MS, nextWeekend, startOf } from "./dates";
import { pollMaps } from "./poll";
import { ranked } from "./poll-rules";
import {
	addPhoto,
	type Id,
	moveSessions,
	type PhotoDoc,
	photoServer,
	type RoundDoc,
} from "./runs";

const PHOTOS_SHOWN = 6;
const FURTHEST_MS = 400 * DAY_MS;

interface EventRow {
	_id: Id;
	deleted?: boolean | null;
	endAt?: Date | null;
	rsvpCounts?: { yes?: number | null } | null;
	startAt: Date;
}

/** A round that is over lists its maps by votes, best first. */
function roundView(rounds: readonly RoundDoc[], index: number) {
	const round = rounds[index] as RoundDoc;
	const over = round.votes.length > 0;
	const maps = over ? ranked(rounds.slice(0, index + 1)) : round.maps;
	return {
		endsAt: round.endsAt.toISOString(),
		maps: maps.map((map) => ({
			map,
			votes: over ? (round.votes[round.maps.indexOf(map)] ?? 0) : null,
		})),
		voteId: String(round.voteId),
	};
}

function photoView(
	photo: PhotoDoc,
	events: Map<string, EventRow>
): FamilyPhoto {
	return {
		cancelled: Boolean(photo.cancelledAt),
		day: photo.day,
		map: photo.map ?? null,
		rounds: photo.rounds.map((_, index) => roundView(photo.rounds, index)),
		sessions: photo.eventIds.flatMap((id) => {
			const event = events.get(String(id));
			return event
				? [
						{
							endAt: (event.endAt ?? event.startAt).toISOString(),
							eventId: String(id),
							going: event.rsvpCounts?.yes ?? 0,
							removed: Boolean(event.deleted),
							startAt: event.startAt.toISOString(),
						},
					]
				: [];
		}),
	};
}

export async function staffFamilyPhotos(
	now = new Date()
): Promise<StaffFamilyPhotos> {
	const [server, photos] = await Promise.all([
		photoServer(),
		FamilyPhotoModel.find()
			.sort({ startAt: -1 })
			.limit(PHOTOS_SHOWN)
			.lean<PhotoDoc[]>(),
	]);
	const [events, maps, live] = await Promise.all([
		EventModel.find({
			_id: { $in: photos.flatMap(({ eventIds }) => eventIds) },
		})
			.select("deleted endAt rsvpCounts startAt")
			.lean<EventRow[]>(),
		server ? pollMaps(server.serverId) : [],
		server ? liveRowOf(server.serverId, now) : null,
	]);
	const byId = new Map(events.map((event) => [String(event._id), event]));
	return {
		maps: maps.length,
		next: nextWeekend(now),
		photos: photos.map((photo) => photoView(photo, byId)),
		server: server
			? {
					address: server.address,
					name: live?.hostname || server.address,
				}
			: null,
	};
}

/** The sessions still to come move along to the new server. */
export async function savePhotoServer(
	actor: StaffActor,
	{ address }: FamilyPhotoServerInput
): Promise<StaffFamilyPhotos> {
	const server = address
		? await GameServerModel.findOne({ address }).select("address").lean()
		: null;
	if (address && !server) {
		throw badRequest("Pick one of our own servers.");
	}
	const before = (await photoServer())?.address ?? "";
	if (before !== address) {
		await withTransaction(async (session) => {
			await FamilyPhotoSettingsModel.updateOne(
				{ key: FAMILY_PHOTO_SETTINGS_KEY },
				{
					$set: {
						hostId: new mongoose.Types.ObjectId(String(actor.id)),
						serverId: server?._id ?? null,
					},
				},
				{ session, upsert: true }
			);
			await moveSessions(before, address, new Date(), session);
			await logStaffAction(
				actor,
				address
					? `set the family photo server to ${address}`
					: "took the family photo server away",
				{ session }
			);
		});
	}
	return await staffFamilyPhotos();
}

export async function startFamilyPhoto(
	actor: StaffActor,
	{ day }: FamilyPhotoStart
): Promise<StaffFamilyPhotos> {
	const left = startOf(day).getTime() - Date.now();
	if (left <= 0 || left > FURTHEST_MS) {
		throw badRequest("Pick a first day in the coming year.");
	}
	const added = await addPhoto(day, (session) =>
		logStaffAction(actor, `added the family photo weekend of ${day}`, {
			session,
		})
	);
	if (!added) {
		throw conflict("There is already a family photo weekend on that day.");
	}
	return await staffFamilyPhotos();
}

/** Sessions that already took place stay in the calendar. */
export async function cancelFamilyPhoto(
	actor: StaffActor,
	day: string,
	reason: string
): Promise<StaffFamilyPhotos> {
	const now = new Date();
	await withTransaction(async (session) => {
		const photo = await FamilyPhotoModel.findOne({ day })
			.session(session)
			.lean<PhotoDoc>();
		if (!photo) {
			throw notFound("There is no family photo weekend on that day.");
		}
		const cancelled = await FamilyPhotoModel.updateOne(
			{ _id: photo._id, cancelledAt: null },
			{ $set: { cancelledAt: now } },
			{ session }
		);
		if (cancelled.modifiedCount === 0) {
			throw conflict("This weekend is already cancelled.");
		}
		const events = await EventModel.updateMany(
			{
				_id: { $in: photo.eventIds },
				deleted: { $ne: true },
				startAt: { $gt: now },
			},
			{ $set: { deleted: true, remarks: reason } },
			{ session }
		);
		if (events.modifiedCount === 0) {
			throw conflict("This weekend is over.");
		}
		await VoteModel.updateMany(
			{
				_id: { $in: photo.rounds.map(({ voteId }) => voteId) },
				endsAt: { $gt: now },
			},
			{ $set: { remarks: reason, result: "closed" } },
			{ session }
		);
		await logStaffAction(
			actor,
			`cancelled the family photo weekend of ${day}: ${reason}`,
			{ session }
		);
	});
	return await staffFamilyPhotos();
}

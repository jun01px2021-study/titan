// The weekends of the Titan Family Photo (#385): adding one with its six
// events, and the server the photos are taken on. What staff change on an
// event, or delete, stays that way.
import {
	EventModel,
	FAMILY_PHOTO_SETTINGS_KEY,
	FamilyPhotoModel,
	FamilyPhotoSettingsModel,
	GameServerModel,
	mongoose,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import { absoluteSiteUrl } from "../../../lib/site";
import { DOOR_MINUTES } from "../door";
import { type PhotoSession, sessionsOf, startOf } from "./dates";

export type Id = mongoose.Types.ObjectId;
export type Session = mongoose.ClientSession;

export interface RoundDoc {
	endsAt: Date;
	maps: string[];
	voteId: Id;
	votes: number[];
}

export interface PhotoDoc {
	_id: Id;
	cancelledAt?: Date | null;
	day: string;
	eventIds: Id[];
	map?: string | null;
	rounds: RoundDoc[];
	startAt: Date;
}

export interface PhotoServer {
	address: string;
	/** The admin who picked it: the map polls are in their name. */
	hostId: Id;
	serverId: Id;
}

/** The server staff picked, or null before they did. */
export async function photoServer(): Promise<PhotoServer | null> {
	const settings = await FamilyPhotoSettingsModel.findOne({
		key: FAMILY_PHOTO_SETTINGS_KEY,
	}).lean<{ hostId?: Id | null; serverId?: Id | null }>();
	if (!(settings?.serverId && settings.hostId)) {
		return null;
	}
	const server = await GameServerModel.findById(settings.serverId)
		.select("address")
		.lean();
	return server
		? {
				address: server.address,
				hostId: settings.hostId,
				serverId: settings.serverId,
			}
		: null;
}

/** Whole addresses: Discord shows this text as well. */
const description = () =>
	`Our yearly family photo: everyone who makes this community what it is, together on one server. Bring your best loadout, find a spot in front of the camera and hold still.

Answer **Going** or **Interested** to get in first. For the first ${DOOR_MINUTES} minutes only players who did can join, and after that the server is open to everyone.

There are six sessions this weekend. Come to the one that suits you, or to all of them. The photos go up on [We are Titan](${absoluteSiteUrl("/weare")}).`;

function eventRow(
	{ endAt, startAt }: PhotoSession,
	index: number,
	{ _id, serverIp, sessions }: { _id: Id; serverIp: string; sessions: number }
) {
	return {
		_id,
		canRegister: true,
		description: description(),
		endAt,
		rsvpCounts: {},
		serverIp,
		startAt,
		tags: ["family-photo"],
		title: `Titan Family Photo, session ${index + 1} of ${sessions}`,
	};
}

/**
 * Adds the weekend that starts on `day` with its events. False when it was
 * added before, also when staff cancelled it since. `log` runs in the same
 * transaction.
 */
export async function addPhoto(
	day: string,
	log?: (session: Session) => Promise<unknown>
): Promise<boolean> {
	if (await FamilyPhotoModel.exists({ day })) {
		return false;
	}
	const sessions = sessionsOf(day);
	const eventIds = sessions.map(() => new mongoose.Types.ObjectId());
	const serverIp = (await photoServer())?.address ?? "";
	try {
		await withTransaction(async (session) => {
			await FamilyPhotoModel.create(
				[{ day, eventIds, startAt: startOf(day) }],
				{
					session,
				}
			);
			await EventModel.insertMany(
				sessions.map((times, index) =>
					eventRow(times, index, {
						_id: eventIds[index] as Id,
						serverIp,
						sessions: sessions.length,
					})
				),
				{ session }
			);
			await log?.(session);
		});
		return true;
	} catch (error) {
		// The other instance added it at the same moment.
		if (isDuplicateKeyError(error)) {
			return false;
		}
		throw error;
	}
}

/** The weekends that are not over and not cancelled. */
export const comingPhotos = (now: Date) =>
	FamilyPhotoModel.find({
		cancelledAt: null,
		startAt: { $gt: new Date(now.getTime() - 3 * 24 * 3_600_000) },
	})
		.sort({ startAt: 1 })
		.lean<PhotoDoc[]>();

/**
 * Moves the sessions still to come from the server `from` ("" for none) to
 * `to`. A session staff gave another server keeps it.
 */
export async function moveSessions(
	from: string,
	to: string,
	now: Date,
	session?: Session
): Promise<number> {
	if (from === to) {
		return 0;
	}
	const photos = await comingPhotos(now).session(session ?? null);
	const moved = await EventModel.updateMany(
		{
			_id: { $in: photos.flatMap(({ eventIds }) => eventIds) },
			serverIp: from,
			startAt: { $gt: now },
		},
		{ $set: { serverIp: to } },
		{ session }
	);
	return moved.modifiedCount;
}

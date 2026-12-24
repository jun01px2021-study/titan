// The door of an event server (#385): for the first minutes of a photo
// session only players who answered Going or Interested, and staff, can join
// its server. The game server asks here (routes/game/domains/event-door.ts).
import { hasRole } from "@hype/auth/role-rank";
import {
	EventModel,
	EventRegistrationModel,
	FamilyPhotoModel,
	GameServerModel,
	type mongoose,
	UserModel,
} from "@hype/db";

type Id = mongoose.Types.ObjectId;

export const DOOR_MINUTES = 10;
const DOOR_MS = DOOR_MINUTES * 60_000;
/** A weekend and a bit: older ones have no session left. */
const PHOTO_MS = 4 * 24 * 3_600_000;
const IN_FIRST = ["yes", "maybe"] as const;

export interface Door {
	eventId: Id;
	from: Date;
	until: Date;
}

/** The door that is on now, or else the next one, of this server. */
export async function nextDoor(
	serverId: Id,
	now = new Date()
): Promise<Door | null> {
	const [server, photos] = await Promise.all([
		GameServerModel.findById(serverId).select("address").lean(),
		FamilyPhotoModel.find({
			cancelledAt: null,
			startAt: { $gt: new Date(now.getTime() - PHOTO_MS) },
		})
			.select("eventIds")
			.lean<{ eventIds: Id[] }[]>(),
	]);
	if (!server?.address || photos.length === 0) {
		return null;
	}
	const event = await EventModel.findOne({
		_id: { $in: photos.flatMap(({ eventIds }) => eventIds) },
		deleted: { $ne: true },
		pending: { $ne: true },
		serverIp: server.address,
		startAt: { $gt: new Date(now.getTime() - DOOR_MS) },
	})
		.sort({ startAt: 1 })
		.select("startAt")
		.lean();
	return event
		? {
				eventId: event._id,
				from: event.startAt,
				until: new Date(event.startAt.getTime() + DOOR_MS),
			}
		: null;
}

/** May this player join the server now? Always, while no door is on. */
export async function mayJoin(
	serverId: Id,
	steamId: string,
	now = new Date()
): Promise<boolean> {
	const door = await nextDoor(serverId, now);
	if (!door || door.from > now) {
		return true;
	}
	const user = await UserModel.findOne({ steamId }).select("role").lean();
	if (hasRole(user?.role, "mod")) {
		return true;
	}
	const signedUp = await EventRegistrationModel.exists({
		$or: [{ steamId }, ...(user ? [{ userId: user._id }] : [])],
		eventId: door.eventId,
		response: { $in: [...IN_FIRST] },
	});
	return signedUp !== null;
}

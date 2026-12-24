// Who gets a recap mail (the season result and the monthly recap): players
// with a confirmed address and recap mail on, who are not banned and have not
// been sent this one yet. The outbox's unique key is what stops a second
// mail; the check here only keeps the job from working on players it is done
// with.
import {
	EmailAddressModel,
	EmailOutboxModel,
	ProfileModel,
	UserModel,
} from "@hype/db";
import { userMirrorBanned } from "@hype/db/lib/bans";

import { BIRTHDAY_SEND_HOUR, localHour } from "./birthdays";
import { emailTargetOn } from "./prefs";

/** No recap mail from this local hour on; it waits for the next morning. */
const LAST_SEND_HOUR = 20;

/** Between 09:00 and 20:00 in the player's time zone (UTC when unknown). */
export function inSendHours(now: Date, timezone?: string | null): boolean {
	const hour = localHour(now, timezone);
	return hour >= BIRTHDAY_SEND_HOUR && hour < LAST_SEND_HOUR;
}

interface Subscriber {
	optIn?: string[];
	optOut?: string[];
	userId: { toString: () => string };
}

interface ProfileLean {
	country?: string | null;
	score?: number | null;
	settings?: { timezone?: string | null } | null;
	steamId?: string;
	userId?: { toString: () => string } | null;
}

export interface RecapPlayer {
	country: string | null;
	score: number;
	steamId: string;
	timezone: string | null;
	userId: string;
}

/** The recap subscribers whose mail with the key `keyOf(userId)` is not queued yet. */
export async function openRecapPlayers(
	keyOf: (userId: string) => string,
	now: Date
): Promise<RecapPlayer[]> {
	const subscribers = (
		await EmailAddressModel.find({ verifiedAt: { $ne: null } })
			.select({ optIn: 1, optOut: 1, userId: 1 })
			.sort({ _id: 1 })
			.lean<Subscriber[]>()
	)
		.filter((s) => emailTargetOn(s, "recap"))
		.map((s) => String(s.userId));
	if (subscribers.length === 0) {
		return [];
	}
	const sent = new Set(
		(
			await EmailOutboxModel.find({
				idempotencyKey: { $in: subscribers.map(keyOf) },
			})
				.select({ idempotencyKey: 1 })
				.lean<{ idempotencyKey: string }[]>()
		).map((r) => r.idempotencyKey)
	);
	const open = subscribers.filter((id) => !sent.has(keyOf(id)));
	if (open.length === 0) {
		return [];
	}
	const [profiles, bans] = await Promise.all([
		ProfileModel.find({ userId: { $in: open } })
			.select({
				country: 1,
				score: 1,
				"settings.timezone": 1,
				steamId: 1,
				userId: 1,
			})
			.lean<ProfileLean[]>(),
		UserModel.find({ _id: { $in: open }, banned: true })
			.select({ banExpires: 1, banned: 1 })
			.lean<
				{
					_id: { toString: () => string };
					banExpires?: Date | null;
					banned?: boolean | null;
				}[]
			>(),
	]);
	const banned = new Set(
		bans.filter((u) => userMirrorBanned(u, now)).map((u) => String(u._id))
	);
	const byUser = new Map(profiles.map((p) => [String(p.userId), p]));
	return open.flatMap((userId) => {
		const profile = byUser.get(userId);
		if (!profile?.steamId || banned.has(userId)) {
			return [];
		}
		return [
			{
				country: profile.country ?? null,
				score: Math.max(0, Math.floor(profile.score ?? 0)),
				steamId: profile.steamId,
				timezone: profile.settings?.timezone ?? null,
				userId,
			},
		];
	});
}

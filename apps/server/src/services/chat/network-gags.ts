// Gags and mutes that hold on every titan server (titantf/titan#813).
// basecomm gags or mutes a player on one server only, until the map or their
// session ends; the `admin.log` event of that action marks the player here, so
// cross-server chat stops sending their lines to the other servers. A mark
// ends with its undo (ungag, unmute, unsilence), or after NETWORK_GAG_MS (the
// `rate_limits` TTL on `resetAt` removes the row).
import { RateLimitModel } from "@hype/db";
import type { AdminLogAction } from "@hype/game-contract";

/** A gag or mute holds on the other servers this long (about a map). */
export const NETWORK_GAG_MS = 60 * 60_000;

type Mark = "gag" | "mute";
const MARKS: readonly Mark[] = ["gag", "mute"];

export interface NetworkGagChange {
	marks: readonly Mark[];
	on: boolean;
}

/** What a staff action marks or clears; a silence is a gag and a mute. */
const CHANGES: Partial<Record<AdminLogAction, NetworkGagChange>> = {
	gag: { marks: ["gag"], on: true },
	mute: { marks: ["mute"], on: true },
	silence: { marks: MARKS, on: true },
	ungag: { marks: ["gag"], on: false },
	unmute: { marks: ["mute"], on: false },
	unsilence: { marks: MARKS, on: false },
};

const markKey = (mark: Mark, steamId: string) => `chat.${mark}.${steamId}`;

/** The change a logged staff action makes, null when it is about neither. */
export const networkGagChange = (
	action: AdminLogAction | null | undefined
): NetworkGagChange | null => (action ? (CHANGES[action] ?? null) : null);

export async function markNetworkGag(
	steamId: string,
	change: NetworkGagChange,
	now = new Date()
): Promise<void> {
	const keys = change.marks.map((mark) => markKey(mark, steamId));
	if (!change.on) {
		await RateLimitModel.deleteMany({ key: { $in: keys } });
		return;
	}
	const resetAt = new Date(now.getTime() + NETWORK_GAG_MS);
	await Promise.all(
		keys.map((key) =>
			RateLimitModel.updateOne(
				{ key },
				{ $set: { count: 1, resetAt } },
				{ upsert: true }
			)
		)
	);
}

export async function isNetworkGagged(
	steamId: string,
	now = new Date()
): Promise<boolean> {
	const row = await RateLimitModel.findOne(
		{
			key: { $in: MARKS.map((mark) => markKey(mark, steamId)) },
			resetAt: { $gt: now },
		},
		{ _id: 1 }
	).lean();
	return row !== null;
}

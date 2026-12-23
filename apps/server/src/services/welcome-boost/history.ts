// When a player last played on our servers, from every play record we keep,
// the imports of the old site and servers included (#1716).
//
// Left out on purpose: chat, contracts, seasons and loot (each is written
// during a session, so a join is always beside it), `game_presences` and
// `game_playtime_days` (deleted long before the joins of the same sessions),
// and `user.titan3FirstSeenAt`, which a sign-in on the website sets too.
import {
	MapPlayerStatModel,
	MvmMissionCompletionModel,
	MvmPlayerModel,
	MvmWaveModel,
	type mongoose,
	NovusMissionCompletionModel,
	NovusPlayerModel,
	NovusWaveModel,
	ServerConnectModel,
	ServerDisconnectModel,
	ServerPlaytimeModel,
	UserChallengeModel,
} from "@hype/db";

type Collection = (typeof ServerConnectModel)["collection"];

/** Written by the import only: the row is from the old site or servers. */
const IMPORTED = { legacyId: { $exists: true } };

/** Records with a date. A function: the models connect after this file loads. */
const datedRecords = (): readonly {
	at: string;
	/** Looked up by account: that is the index the collection has. */
	byUser?: boolean;
	from: Collection;
}[] => [
	{ at: "createdAt", from: ServerConnectModel.collection },
	{ at: "createdAt", from: ServerDisconnectModel.collection },
	{ at: "lastPlayedAt", from: MapPlayerStatModel.collection },
	{ at: "playedAt", from: MvmWaveModel.collection },
	{ at: "completedAt", from: MvmMissionCompletionModel.collection },
	{ at: "playedAt", from: NovusWaveModel.collection },
	{ at: "completedAt", from: NovusMissionCompletionModel.collection },
	// Old challenges were done on the servers; new ones can be done elsewhere.
	{ at: "completedAt", byUser: true, from: UserChallengeModel.collection },
];

/** Imported rows without a date: they only say that the player is not new. */
const undatedRecords = (): readonly Collection[] => [
	ServerPlaytimeModel.collection,
	MvmPlayerModel.collection,
	NovusPlayerModel.collection,
];

export interface HistoryPlayer {
	/** `Profile.lastPlayedAt`; a join on Titan 3 replaces the imported date. */
	lastPlayedAt?: Date | null;
	/** `Profile.legacyId`: the account is from the old site. */
	legacyId?: unknown;
	steamId: string;
	userId: mongoose.Types.ObjectId;
}

export interface PlayHistory {
	/** The newest game with a known date. */
	last: Date | null;
	/** They were here before, even when no date is known. */
	older: boolean;
}

/**
 * What we know of a player's games. `before` leaves out everything from that
 * moment on; without it later records count too, which is what a join that
 * reaches us late needs.
 */
export async function playHistory(
	player: HistoryPlayer,
	opts: { before?: Date; session?: mongoose.ClientSession } = {}
): Promise<PlayHistory> {
	const { before, session } = opts;
	const { steamId, userId } = player;
	const later = (known: Date | null, at: unknown): Date | null => {
		if (!(at instanceof Date) || (before && at >= before)) {
			return known;
		}
		return known && known >= at ? known : at;
	};
	let last = later(null, player.lastPlayedAt);
	for (const { at, byUser, from } of datedRecords()) {
		// biome-ignore lint/performance/noAwaitInLoops: one call at a time in a transaction
		const row = await from.findOne(
			{
				...(byUser ? { ...IMPORTED, userId } : { steamId }),
				[at]: { $type: "date", ...(before ? { $lt: before } : {}) },
			},
			{ projection: { [at]: 1 }, session, sort: { [at]: -1 as const } }
		);
		last = later(last, row?.[at]);
	}
	let older = last !== null || (player.legacyId ?? null) !== null;
	for (const from of older ? [] : undatedRecords()) {
		// biome-ignore lint/performance/noAwaitInLoops: one call at a time in a transaction
		const row = await from.findOne(
			{ ...IMPORTED, steamId },
			{ projection: { _id: 1 }, session }
		);
		if (row) {
			older = true;
			break;
		}
	}
	return { last, older };
}

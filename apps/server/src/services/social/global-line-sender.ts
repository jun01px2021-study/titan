// Sends the waiting all-server chat lines (#163), one at a time, whatever
// they are about: the rarest first, LINE_GAP_MS apart, and the same player is
// not named for the same thing twice within PLAYER_GAP_MS (what happens
// meanwhile joins one line, ./global-lines.ts). Runs from the
// `global-chat-lines` job.
//
// One short sentence each (./global-line-words.ts), with the players' own chat
// names and the items in their rarity colours (./global-line-text.ts). The
// player's switches are read again here: a line that waited while the player
// went private is not sent. The server that said it in its own chat when it
// happened is left out. Players with Global Chat off do not see any (game:
// titan-server/broadcast.sp).
import type { FeedKind } from "@hype/contracts/feed-settings";
import { GlobalLineModel, type mongoose, ProfileModel } from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { queueInGameBroadcast } from "../casino/common";
import { globalLineText, lineLooks } from "./global-line-text";
import { lineWords } from "./global-line-words";
import { LINE_MAX_AGE_MS } from "./global-lines";
import { sharesMoment } from "./moment-posts";

/** Time between two lines, of every kind together. */
export const LINE_GAP_MS = 30_000;
/** Time between two lines about the same player and the same kind of thing. */
export const PLAYER_GAP_MS = 2 * 60_000;

const BATCH = 50;

/** Shown in the middle of the screen too, as they always were. */
const CENTER_KINDS = new Set<string>(["plus_donation", "safe_unlocked"]);

interface Named {
	name?: string | null;
	settings?: Parameters<typeof sharesMoment>[0]["settings"];
	steamId: string;
}

/** Whether everyone the line names still lets it be told. */
async function mayTell(
	kind: string,
	steamIds: readonly string[],
	session: mongoose.ClientSession
): Promise<Named[] | null> {
	const players = await ProfileModel.find({ steamId: { $in: steamIds } })
		.select("name settings steamId")
		.session(session)
		.lean<Named[]>();
	return players.length === new Set(steamIds).size &&
		players.every((player) => sharesMoment(player, kind as FeedKind))
		? players
		: null;
}

/** Take one line off the list and send it; false when it may not be told. */
const sendLine = (id: mongoose.Types.ObjectId, now: Date) =>
	withTransaction(async (session) => {
		const line = await GlobalLineModel.findOneAndUpdate(
			{ _id: id, sentAt: null },
			{ $set: { sentAt: now } },
			{ returnDocument: "after", session }
		).lean();
		if (!line) {
			return false;
		}
		const { steamId } = line;
		const players = await mayTell(
			line.kind,
			[...(steamId ? [steamId] : []), ...(line.others ?? [])],
			session
		);
		const words =
			players &&
			lineWords(line, {
				name: players.find((player) => player.steamId === steamId)?.name ?? "",
				steamId: steamId ?? "",
			});
		if (!words) {
			await GlobalLineModel.deleteOne({ _id: id }, { session });
			return false;
		}
		const text = globalLineText(words, await lineLooks(words));
		await queueInGameBroadcast(
			{
				chat: text.chat,
				notOn: line.saidOn ?? null,
				...(CENTER_KINDS.has(line.kind) ? { center: text.center } : {}),
			},
			session
		);
		return true;
	});

export interface SendResult {
	/** When the next line may go; null when none waits. */
	nextAt: Date | null;
	/** The kind that was sent. */
	sent: string | null;
}

/** Send the rarest waiting line, if one may go now. */
export async function sendGlobalLine(now = new Date()): Promise<SendResult> {
	const ago = (ms: number) => new Date(now.getTime() - ms);
	const nextAt = new Date(now.getTime() + LINE_GAP_MS);
	await GlobalLineModel.deleteMany({
		at: { $lt: ago(LINE_MAX_AGE_MS) },
		sentAt: null,
	});
	const [waiting, recent] = await Promise.all([
		GlobalLineModel.find({ sentAt: null })
			.sort({ rank: -1, at: 1 })
			.limit(BATCH)
			.select("kind steamId")
			.lean(),
		GlobalLineModel.find({ sentAt: { $gt: ago(PLAYER_GAP_MS) } })
			.sort({ sentAt: -1 })
			.select("kind sentAt steamId")
			.lean(),
	]);
	if (waiting.length === 0) {
		return { nextAt: null, sent: null };
	}
	const last = recent[0]?.sentAt?.getTime() ?? 0;
	if (last + LINE_GAP_MS > now.getTime()) {
		return { nextAt: new Date(last + LINE_GAP_MS), sent: null };
	}
	const told = new Set(
		recent.flatMap(({ kind, steamId }) =>
			steamId ? [`${kind} ${steamId}`] : []
		)
	);
	for (const line of waiting) {
		if (told.has(`${line.kind} ${line.steamId}`)) {
			continue;
		}
		// biome-ignore lint/performance/noAwaitInLoops: the first line that may be told ends the loop.
		if (await sendLine(line._id, now)) {
			return { nextAt, sent: line.kind };
		}
	}
	const left = await GlobalLineModel.exists({ sentAt: null });
	return { nextAt: left ? nextAt : null, sent: null };
}

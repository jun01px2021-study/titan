// A random old line of the global chat for `!throwback` (titantf/titan#124,
// game: titan-chat/throwback.sp). Only lines every visitor could read: sent to
// every server or in the website's global chat. Team chat, one server's own
// lines, commands, links, mentions and very short lines are left out. A line
// staff deleted is gone from the collection. The author's privacy, bans and
// gags and the words staff swap (titantf/titan#177) are read again at every
// pick, so a change counts at once.
import { plainPlayerName, plainText } from "@hype/contracts/colour-codes";
import { findBlockedWord } from "@hype/contracts/text-blocklist";
import { ChatMessageModel, ProfileModel } from "@hype/db";
import {
	type ChatThrowbackResponse,
	THROWBACK_NAME_BYTES,
	THROWBACK_TEXT_BYTES,
} from "@hype/game-contract";

import { isNetworkGagged } from "../../chat/network-gags";
import { replacedText } from "../../chat/replace";
import { getActiveBan } from "../../core/bans";
import { cached } from "../../stats/cache";
import { DAY_MS, stripGameMarkup } from "./util";

/** Shorter lines ("gg", "hello there") are no memory. */
export const THROWBACK_MIN_CHARS = 20;
/** A line is old after this long. */
export const THROWBACK_MIN_DAYS = 7;
const POOL_SIZE = 300;
const POOL_MS = 60 * 60_000;
/** Lines tried for one answer before it is "none". */
const TRIES = 8;

/** Not a command, one line, no "@" and no web address. */
const PLAIN_LINE = `^(?![!/])(?!.*(?:https?:|www\\.|steam:))[^@\\r\\n]{${THROWBACK_MIN_CHARS},${THROWBACK_TEXT_BYTES}}$`;

interface PoolLine {
	createdAt: Date;
	id: string;
	steamId: string;
	text: string;
}

/** Long enough to be a memory, short enough for a chat line, and clean. */
const fitsAnswer = (text: string): boolean =>
	text.length >= THROWBACK_MIN_CHARS &&
	Buffer.byteLength(text) <= THROWBACK_TEXT_BYTES &&
	findBlockedWord(text) === null;

/** Random lines; a pick reads many rows, so once an hour (as `randomNames`). */
const pool = () =>
	cached("game:throwback", POOL_MS, async (): Promise<PoolLine[]> => {
		const rows = await ChatMessageModel.aggregate<{
			_id: unknown;
			createdAt: Date;
			message: string;
			steamId: string;
		}>([
			{
				$match: {
					bubble: { $ne: true },
					createdAt: {
						$lt: new Date(Date.now() - THROWBACK_MIN_DAYS * DAY_MS),
					},
					discordName: { $exists: false },
					global: true,
					message: { $options: "i", $regex: PLAIN_LINE },
				},
			},
			{ $sample: { size: POOL_SIZE } },
			{ $project: { createdAt: 1, message: 1, steamId: 1 } },
		]);
		return rows
			.map((row) => ({
				createdAt: row.createdAt,
				id: String(row._id),
				steamId: row.steamId,
				text: stripGameMarkup(plainText(row.message)),
			}))
			.filter(({ text }) => fitsAnswer(text));
	});

/** The line with the words staff swap, null when it does not fit any more. */
async function shownText(line: PoolLine): Promise<string | null> {
	const text = await replacedText(line.text);
	return fitsAnswer(text) ? text : null;
}

/** The author's name when the line may be shown now, else null. */
async function shownAuthor(line: PoolLine): Promise<string | null> {
	const [kept, profile, ban, gagged] = await Promise.all([
		ChatMessageModel.exists({ _id: line.id }),
		ProfileModel.findOne(
			{ steamId: line.steamId },
			{ _id: 0, name: 1, "settings.privateProfile": 1 }
		).lean<{
			name?: string | null;
			settings?: { privateProfile?: boolean | null } | null;
		} | null>(),
		getActiveBan(line.steamId),
		isNetworkGagged(line.steamId),
	]);
	if (!(kept && profile) || profile.settings?.privateProfile || ban || gagged) {
		return null;
	}
	const name = stripGameMarkup(plainPlayerName(profile.name), 32);
	const fits =
		name !== "" &&
		Buffer.byteLength(name) <= THROWBACK_NAME_BYTES &&
		findBlockedWord(name) === null;
	return fits ? name : null;
}

const dayFormat = new Intl.DateTimeFormat("en-GB", {
	day: "numeric",
	month: "short",
	timeZone: "UTC",
	year: "numeric",
});

/** `GET /chat/throwback`. */
export async function chatThrowback(): Promise<ChatThrowbackResponse> {
	const lines = [...(await pool())];
	for (let left = TRIES; left > 0 && lines.length > 0; left -= 1) {
		const [line] = lines.splice(Math.floor(Math.random() * lines.length), 1);
		// biome-ignore lint/performance/noAwaitInLoops: the first line that fits ends the loop
		const text = line ? await shownText(line) : null;
		const name = line && text ? await shownAuthor(line) : null;
		if (line && text && name) {
			return { line: { date: dayFormat.format(line.createdAt), name, text } };
		}
	}
	return { line: null };
}

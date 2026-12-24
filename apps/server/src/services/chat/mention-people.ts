// The players an @mention in chat can reach, and how each of them hears about
// it (titantf/titan#1568): on their game server, or as a notification on the
// website. The matching itself is in mentions.ts.
import { CHAT_MENTION_MAX, type ChatMention } from "@hype/contracts/chat";
import { plainPlayerName } from "@hype/contracts/colour-codes";
import { isSteamId64, mentionName } from "@hype/contracts/mentions";
import { GameServerModel, type mongoose, ProfileModel } from "@hype/db";

import { hitMongo } from "../../lib/rate-limit";
import { logEvent } from "../../lib/request-log";
import { plusBeside } from "../core/badges";
import { lookupMentions } from "../core/mention-links";
import { webOnlineFilter } from "../core/presence";
import {
	loadProfileCards,
	loadUserCards,
	type UserCard,
} from "../core/user-cards";
import { stripGameMarkup } from "../game/players-chat/util";
import { liveRows } from "../servers/live-state/read";
import { LISTED_SERVERS } from "../servers/servers-live";
import { blockersAmong } from "../social/block-checks";
import { notify, type SocialNotification } from "../social/notify";
import { cached } from "../stats/cache";
import { badgeFor } from "./format";
import type { ChatLiveRow } from "./live/hub";
import {
	findMentions,
	handleGroup,
	type MentionPerson,
	type StoredMention,
} from "./mentions";

/** Cache key of the players online (tests clear it). */
export const MENTION_PEOPLE_CACHE = "chat:mention-people";
const PEOPLE_TTL_MS = 5000;

/** The same player hears about the same author at most this often. */
const PAIR_WINDOW_MS = 30_000;
/** Mention notices one author causes per minute, everyone together. */
const AUTHOR_WINDOW_MS = 60_000;
const AUTHOR_MAX = 5;

/** What the idle handler puts in front of a name (titan-chat CHAT_AFK_TAG). */
const AFK_TAG = "AFK | ";

/** Name colours the website draws, without "#" (as in authors.ts). */
const HEX_COLOR_RE = /^[0-9a-f]{3,8}$/iu;

type ObjectId = mongoose.Types.ObjectId;

/** What a game server says about a player on it. */
export interface LivePlayer {
	name: string;
	/** 2 RED, 3 BLU, else no team. */
	team: number;
}

interface OnlinePeople {
	/** Players on public servers and members on the website, not in private. */
	everyone: MentionPerson[];
	/** The players on every server, by SteamID64. */
	live: ReadonlyMap<string, LivePlayer>;
	/** The players of each server, by its address. */
	onServer: ReadonlyMap<string, MentionPerson[]>;
	/** The server each player is on, by SteamID64. */
	playing: ReadonlyMap<string, string>;
}

interface ProfileNames {
	name?: string | null;
	settings?: { privateProfile?: boolean | null } | null;
	steamId: string;
	username?: string | null;
}

const PROFILE_NAMES = {
	name: 1,
	"settings.privateProfile": 1,
	steamId: 1,
	username: 1,
} as const;

/** A name without the idle handler's tag: "AFK" is never part of it. */
export const withoutAfkTag = (name: string): string =>
	name.startsWith(AFK_TAG) ? name.slice(AFK_TAG.length).trim() : name;

/** A name for a game chat line or menu. */
export const inGameName = (name: string): string =>
	withoutAfkTag(stripGameMarkup(plainPlayerName(name), 64));

/** A player's name as people read it: no idle tag, no colour codes. */
const shownName = (name: string | undefined): string =>
	mentionName(withoutAfkTag(plainPlayerName(name)));

const namesOf = (
	profile: ProfileNames | undefined,
	liveName = ""
): string[] => [
	...new Set(
		[
			inGameName(liveName),
			stripGameMarkup(profile?.name ?? "", 64),
			profile?.username ?? "",
		].filter(Boolean)
	),
];

/** Everyone playing or on the website now, read at most every few seconds. */
const onlinePeople = (): Promise<OnlinePeople> =>
	cached(MENTION_PEOPLE_CACHE, PEOPLE_TTL_MS, async () => {
		const now = new Date();
		const [servers, listed, live, web] = await Promise.all([
			GameServerModel.find({}, { address: 1 }).lean(),
			GameServerModel.distinct("_id", LISTED_SERVERS),
			liveRows(now),
			ProfileModel.find(webOnlineFilter(now), PROFILE_NAMES).lean<
				ProfileNames[]
			>(),
		]);
		const addressOf = new Map(servers.map((s) => [String(s._id), s.address]));
		const isListed = new Set(listed.map(String));
		// Bots and players only the server query knows have no SteamID64.
		const players = live.flatMap((row) => {
			const address = addressOf.get(String(row.serverId));
			return address
				? row.playerList
						.filter((p) => isSteamId64(p.steamId))
						.map((p) => ({
							address,
							listed: isListed.has(String(row.serverId)),
							name: p.name,
							steamId: p.steamId,
							team: p.team,
						}))
				: [];
		});
		const profiles = new Map(
			(
				await ProfileModel.find(
					{ steamId: { $in: players.map((p) => p.steamId) } },
					PROFILE_NAMES
				).lean<ProfileNames[]>()
			).map((p) => [p.steamId, p])
		);
		const onServer = new Map<string, MentionPerson[]>();
		const playing = new Map<string, string>();
		const everyone: MentionPerson[] = [];
		const inGame = new Map<string, LivePlayer>();
		for (const player of players) {
			const { address, listed: isPublic, name, steamId, team } = player;
			const profile = profiles.get(steamId);
			const person = { names: namesOf(profile, name), steamId };
			onServer.set(address, [...(onServer.get(address) ?? []), person]);
			playing.set(steamId, address);
			inGame.set(steamId, { name, team });
			// A hidden online status stays hidden: no name finds them elsewhere.
			if (isPublic && !profile?.settings?.privateProfile) {
				everyone.push(person);
			}
		}
		for (const profile of web) {
			if (
				!(playing.has(profile.steamId) || profile.settings?.privateProfile) &&
				isSteamId64(profile.steamId)
			) {
				everyone.push({ names: namesOf(profile), steamId: profile.steamId });
			}
		}
		return { everyone, live: inGame, onServer, playing };
	});

/** The players on every game server now, by SteamID64. */
export const livePlayers = async (): Promise<ReadonlyMap<string, LivePlayer>> =>
	(await onlinePeople()).live;

/**
 * Players anyone may find by name: on a public server or on the website now,
 * and not hiding it.
 */
export const publicPeople = async (): Promise<readonly MentionPerson[]> =>
	(await onlinePeople()).everyone;

/** A new public chat line, before it is stored. */
export interface MentionLine {
	channel: string;
	/** Every server and the Global channel show it. */
	global: boolean;
	message: string;
	/** Players the author picked from the @ list on the website. */
	picked?: readonly string[];
	steamId: string;
	userId: ObjectId | string | null | undefined;
	/** Written on the website. */
	web: boolean;
}

export interface LineMentions {
	/** Undefined: the text has no "@", nothing is stored. */
	mentions: StoredMention[] | undefined;
	/** Send once the line is stored. */
	notices: SocialNotification[];
}

/** The players with these SteamIDs, by every name a text may use. */
export async function pickedPeople(
	steamIds: readonly string[]
): Promise<MentionPerson[]> {
	if (steamIds.length === 0) {
		return [];
	}
	const rows = await ProfileModel.find(
		{ steamId: { $in: [...steamIds] } },
		PROFILE_NAMES
	).lean<ProfileNames[]>();
	return rows.map((p) => ({
		// The composer writes the name as the picker shows it.
		names: [...namesOf(p), mentionName(p.name ?? "")].filter(Boolean),
		steamId: p.steamId,
	}));
}

/**
 * How a mentioned player is told: "game" when a server that hears this line
 * has them, "local" when their own server's chat plugin already told them,
 * else "site".
 */
function noticeWay(
	line: MentionLine,
	server: string | undefined
): "game" | "local" | "none" | "site" {
	const reachesOthers = line.global || line.web;
	if (server === line.channel) {
		return line.web ? "game" : "local";
	}
	if (server !== undefined && line.global) {
		return "game";
	}
	return reachesOthers ? "site" : "none";
}

/** One notice per pair and window, a few per author and minute. */
async function withinLimits(author: string, target: string): Promise<boolean> {
	const pair = await hitMongo(
		`chat.mention.${author}.${target}`,
		PAIR_WINDOW_MS
	);
	if (pair.count > 1) {
		return false;
	}
	const all = await hitMongo(`chat.mention.${author}`, AUTHOR_WINDOW_MS);
	return all.count <= AUTHOR_MAX;
}

/** Marks the mentions a game server tells and lists the website notices. */
async function decideNotices(
	line: MentionLine,
	mentions: StoredMention[],
	playing: ReadonlyMap<string, string>
): Promise<SocialNotification[]> {
	const told = new Map<string, StoredMention>();
	for (const mention of mentions) {
		const { steamId } = mention;
		const way = noticeWay(line, playing.get(steamId));
		if (
			steamId !== line.steamId &&
			!told.has(steamId) &&
			(way === "game" || way === "site")
		) {
			told.set(steamId, mention);
		}
	}
	if (told.size === 0) {
		return [];
	}
	const cards = await loadProfileCards([line.steamId, ...told.keys()], {
		by: "steamId",
	});
	const authorId = line.userId ?? cards.get(line.steamId)?.userId;
	const blockers = await blockersAmong(
		authorId,
		[...told.keys()].flatMap((id) => cards.get(id)?.userId ?? [])
	);
	const notices: SocialNotification[] = [];
	for (const [steamId, mention] of told) {
		const recipientId = cards.get(steamId)?.userId;
		if (
			(recipientId && blockers.has(String(recipientId))) ||
			// biome-ignore lint/performance/noAwaitInLoops: the author's limit counts one by one
			!(await withinLimits(line.steamId, steamId))
		) {
			continue;
		}
		if (noticeWay(line, playing.get(steamId)) === "game") {
			mention.notify = true;
		} else if (recipientId) {
			notices.push({
				message: `${shownName(cards.get(line.steamId)?.name) || "Someone"} has mentioned you in the chat.`,
				payload: { href: `/chat?channel=${encodeURIComponent(line.channel)}` },
				recipientId,
				senderId: authorId ?? undefined,
				title: "New Mention",
				type: "social.mention",
			});
		}
	}
	return notices;
}

/** The players a line can mean, and where each of them plays. */
type MentionScope = Pick<
	MentionLine,
	"channel" | "global" | "message" | "picked" | "web"
>;

/**
 * Who a line mentions. Players of the line's own server come first; the other
 * servers and the website only for a line that reaches them.
 */
async function matchLine(line: MentionScope) {
	const [online, directory, picked] = await Promise.all([
		onlinePeople(),
		lookupMentions([line.message]),
		pickedPeople(line.picked ?? []),
	]);
	const mentions = findMentions(line.message, [
		{ exact: true, people: picked },
		{ people: online.onServer.get(line.channel) ?? [] },
		{ people: line.global || line.web ? online.everyone : [] },
		handleGroup(directory),
	]);
	return { mentions, playing: online.playing };
}

/** A line a game server is about to show, with the players it found itself. */
export interface OwnLine {
	channel: string;
	/** Players of the server by the words that name them in the line. */
	found: readonly MentionPerson[];
	message: string;
	teamOnly: boolean;
}

/**
 * Who a line on a game server's own chat mentions, for drawing it there; tells
 * nobody. What the server matched itself counts first: it knows its players to
 * the second. A team line never means anyone outside the server.
 */
export async function ownLineMentions(line: OwnLine): Promise<StoredMention[]> {
	const { channel, found, message, teamOnly } = line;
	const own = findMentions(message, [{ exact: true, people: found }]);
	if (teamOnly) {
		return own;
	}
	const { mentions } = await matchLine({
		channel,
		global: true,
		message,
		web: false,
	});
	const taken = (m: StoredMention) =>
		own.some(
			(o) => o.start < m.start + m.length && m.start < o.start + o.length
		);
	return [...own, ...mentions.filter((m) => !taken(m))]
		.sort((a, b) => a.start - b.start)
		.slice(0, CHAT_MENTION_MAX);
}

/**
 * Who a new public line mentions, and who is told how. Never call it for a
 * team, party or private line.
 */
export async function mentionsOf(line: MentionLine): Promise<LineMentions> {
	if (!line.message.includes("@")) {
		return { mentions: undefined, notices: [] };
	}
	try {
		const { mentions, playing } = await matchLine(line);
		const notices = await decideNotices(line, mentions, playing);
		return { mentions, notices };
	} catch (error) {
		// The line matters more than its links: it is stored without them.
		logEvent("warn", { action: "chat.mentions_failed" }, error);
		return { mentions: undefined, notices: [] };
	}
}

/** Sends the website notices of a stored line; a failure never fails the line. */
export async function sendMentionNotices(
	notices: SocialNotification[]
): Promise<void> {
	try {
		await notify(notices);
	} catch (error) {
		logEvent("warn", { action: "chat.mention_notice_failed" }, error);
	}
}

/** A stored text with its mentions: a chat line or a private message. */
export type MentionRow = Pick<ChatLiveRow, "_id" | "mentions" | "message">;

/** Stored mentions that still point at a player and at their place in the text. */
export const usable = (row: MentionRow): StoredMention[] =>
	(row.mentions ?? []).filter(
		(m) =>
			isSteamId64(m.steamId) && m.start + m.length <= (row.message ?? "").length
	);

/** How the website draws the name: only what the player has, nothing else. */
function siteLook(card: UserCard | undefined): Partial<ChatMention> {
	if (!card) {
		return {};
	}
	const nameColor = card.nameColor.replace("#", "");
	const badge = badgeFor({
		plusUntil: card.plusUntil,
		// Undercover staff (#1242) show no staff badge.
		role: card.undercover ? null : card.roleRaw,
		steamId: card.steamId,
	});
	return {
		...(badge ? { badge } : {}),
		...(HEX_COLOR_RE.test(nameColor) ? { nameColor } : {}),
		...plusBeside(badge, card.plus),
		...(card.tags ? { tags: card.tags } : {}),
	};
}

/**
 * The mentions of the lines as clients show them, by message id, each with the
 * name the player has now and its look. A line from before mentions were stored gets only
 * what is certain: a handle or SteamID64 typed in full.
 */
export async function shownMentions(
	rows: readonly MentionRow[]
): Promise<Map<string, ChatMention[]>> {
	const old = rows.filter((r) => !r.mentions && r.message?.includes("@"));
	const directory =
		old.length > 0
			? handleGroup(await lookupMentions(old.map((r) => r.message ?? "")))
			: null;
	const found = new Map<string, StoredMention[]>();
	for (const row of rows) {
		const mentions =
			directory && !row.mentions
				? findMentions(row.message ?? "", [directory])
				: usable(row);
		if (mentions.length > 0) {
			found.set(String(row._id), mentions);
		}
	}
	if (found.size === 0) {
		return new Map();
	}
	const cards = await loadUserCards(
		[...found.values()].flat().map((m) => m.steamId),
		{ by: "steamId" }
	);
	const textOf = new Map(rows.map((r) => [String(r._id), r.message ?? ""]));
	return new Map(
		[...found].map(([id, mentions]) => [
			id,
			mentions.map(({ length, start, steamId }) => ({
				length,
				name:
					shownName(cards.get(steamId)?.name) ||
					(textOf.get(id) ?? "").slice(start + 1, start + length),
				start,
				steamId,
				...siteLook(cards.get(steamId)),
			})),
		])
	);
}

/** The players a game server tells about a relayed line. */
export const noticedPlayers = (row: ChatLiveRow): string[] =>
	usable(row)
		.filter((m) => m.notify)
		.map((m) => m.steamId);

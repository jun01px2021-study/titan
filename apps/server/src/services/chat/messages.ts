// Cross-server chat: channels, history, polling and posting. New lines reach
// viewers through the live stream (live/web.ts); the polling read stays as
// the fallback for clients that cannot hold a stream open.
import type {
	ChannelList,
	ChatChannel,
	ChatMessage,
	ChatPresence,
	MessagesResponse,
	OpenChannelResponse,
	PostMessageResponse,
} from "@hype/contracts/chat";
import { ChatMessageModel, GLOBAL_CHAT_CHANNEL } from "@hype/db";

import { type ChatAuthor, loadAuthors } from "./authors";
import { idOf, shownTo } from "./blocked";
import { ObjectId, type QueryFilter } from "./db";
import type { ChatActor } from "./emotes";
import { resolveEmotes } from "./emotes";
import { ChatError } from "./errors";
import {
	CHANNEL_INITIAL_LIMIT,
	CHANNEL_PAGE_LIMIT,
	cleanServerName,
	globalServerLabel,
	isValidChannel,
} from "./format";
import { ensureChatFeed } from "./live/feed";
import { type ChatLiveRow, chatHub } from "./live/hub";
import {
	type ChatMapChangeDto,
	type MapChangeSpan,
	mapChangesIn,
} from "./map-changes";
import { channelMembers, sharedChannelMembers } from "./members";
import { lastMessages } from "./previews";
import {
	type ChatPresenceEvent,
	type ChatServer,
	chatServerDirectory,
	hasChatServerDirectory,
} from "./servers";

/* ---------------------------------- types --------------------------------- */

export type ChatMessageDto = ChatMessage<Date>;
export type ChatPresenceDto = ChatPresence<Date>;
export type ChatChannelDto = ChatChannel<Date>;

/** A stored chat line (one shape for reads and for the live hub). */
export type MessageRow = ChatLiveRow;

/* -------------------------------- channels -------------------------------- */

export const isGlobal = (channel: string) => channel === GLOBAL_CHAT_CHANNEL;

/** Mongo filter for a channel: global shows every message (legacy load_chat). */
const channelFilter = (channel: string): QueryFilter<MessageRow> =>
	isGlobal(channel) ? {} : { channel };

function assertChannel(channel: string): void {
	if (!isValidChannel(channel)) {
		throw new ChatError(400, "INVALID_CHANNEL", "Invalid chat channel.");
	}
}

const serverToChannel = (s: ChatServer): ChatChannelDto => ({
	connecting: s.connecting,
	countryId: s.countryId,
	flagId: s.flagId,
	id: s.ip,
	joinable: s.online,
	kind: "server",
	map: s.online ? s.map : "",
	name: s.online ? cleanServerName(s.hostname) : "",
	online: s.online,
	last: null,
	players: s.online ? s.players : 0,
	slots: s.online ? s.slots : 0,
});

const contains = (haystack: string, needle: string) =>
	haystack.toLowerCase().includes(needle);

/**
 * Channels for the sidebar (legacy load_chatlist.php), each open channel with
 * a preview of its newest message ("You: …" for the viewer's own).
 */
export async function listChannels(
	search = "",
	viewerSteamId: string | null = null
): Promise<ChannelList<Date>> {
	const q = search.trim().toLowerCase();
	const servers = await chatServerDirectory().listServers();
	// Legacy order: region_id DESC, country_id ASC.
	servers.sort(
		(a, b) =>
			b.regionId.localeCompare(a.regionId) ||
			a.countryId.localeCompare(b.countryId)
	);
	let players = 0;
	let slots = 0;
	const channels: ChatChannelDto[] = [];
	for (const server of servers) {
		if (!server.online) {
			// Legacy always lists dead servers (greyed out), regardless of the search.
			channels.push(serverToChannel(server));
			continue;
		}
		players += server.players;
		slots += server.slots;
		if (
			!q ||
			contains(server.countryId, q) ||
			contains(server.hostname, q) ||
			contains(server.map, q)
		) {
			channels.push(serverToChannel(server));
		}
	}
	if (!hasChatServerDirectory()) {
		// No servers package wired yet: offer channels that have recent history.
		const recent = await ChatMessageModel.aggregate<{
			_id: string;
			serverName: string;
		}>([
			{ $match: { channel: { $ne: GLOBAL_CHAT_CHANNEL } } },
			{ $sort: { _id: -1 } },
			{ $limit: 5000 },
			{ $group: { _id: "$channel", serverName: { $first: "$serverName" } } },
			{ $sort: { _id: 1 } },
		]);
		for (const row of recent) {
			const name = cleanServerName(row.serverName || row._id);
			if (q && !contains(name, q)) {
				continue;
			}
			channels.push({
				connecting: 0,
				countryId: "",
				flagId: "",
				id: row._id,
				joinable: true,
				kind: "server",
				last: null,
				map: "",
				name,
				online: false,
				players: 0,
				slots: 0,
			});
		}
	}
	const showGlobal = !q || "global".includes(q);
	const globalChannel: ChatChannelDto = {
		connecting: 0,
		countryId: "",
		flagId: "",
		id: GLOBAL_CHAT_CHANNEL,
		joinable: true,
		kind: "global",
		last: null,
		map: "",
		name: "Global",
		online: true,
		players,
		slots,
	};
	const listed = showGlobal ? [globalChannel, ...channels] : channels;
	const previews = await lastMessages(
		listed.filter((c) => c.joinable).map((c) => c.id),
		viewerSteamId
	);
	return {
		channels: listed.map((c) => ({
			...c,
			last: previews.last.get(c.id) ?? null,
		})),
		emotes: previews.emotes,
		global: { players, slots },
	};
}

/** Server display name + map for a channel (legacy chat_post.php). */
async function channelServerInfo(
	channel: string
): Promise<{ map: string; name: string; server: ChatServer | null }> {
	if (isGlobal(channel)) {
		return { map: "", name: "Global", server: null };
	}
	const servers = await chatServerDirectory().listServers();
	const server = servers.find((s) => s.ip === channel) ?? null;
	if (server?.online) {
		return { map: server.map, name: cleanServerName(server.hostname), server };
	}
	return { map: "Unknown", name: "Unknown", server };
}

/* -------------------------------- messages -------------------------------- */

/**
 * Rows as the client shows them in `channel`. Apart from `mine` the result
 * only depends on whether `channel` is the global one.
 */
export async function toDtos(
	rows: MessageRow[],
	channel: string,
	viewer: Pick<ChatActor, "steamId"> | null
): Promise<{
	emotes: Record<string, string>;
	items: ChatMessageDto[];
}> {
	const [authors, emotes] = await Promise.all([
		loadAuthors(rows.map((r) => r.steamId)),
		resolveEmotes(rows.map((r) => r.message ?? "")),
	]);
	const items = rows.map((r) => ({
		author: authors.get(r.steamId) as ChatAuthor,
		channel: r.channel,
		createdAt: r.createdAt,
		id: String(r._id),
		map: r.map ?? "",
		message: r.message ?? "",
		mine: viewer?.steamId === r.steamId,
		serverName: isGlobal(channel)
			? globalServerLabel(r.serverName ?? "")
			: (r.serverName ?? ""),
		web: !!r.web,
	}));
	return { emotes, items };
}

async function presenceDtos(
	channel: string,
	after: Date
): Promise<ChatPresenceDto[]> {
	const events = await chatServerDirectory().presenceEvents(
		isGlobal(channel) ? null : channel,
		{ after, limit: CHANNEL_PAGE_LIMIT }
	);
	return presenceToDtos(events, channel);
}

/** Join/leave events as the client shows them in `channel`. */
export async function presenceToDtos(
	events: ChatPresenceEvent[],
	channel: string
): Promise<ChatPresenceDto[]> {
	if (events.length === 0) {
		return [];
	}
	const authors = await loadAuthors(events.map((e) => e.steamId));
	return events.map((e) => ({
		at: e.at,
		author: authors.get(e.steamId) as ChatAuthor,
		id: e.id,
		kind: e.kind,
		serverName: isGlobal(channel) ? globalServerLabel(e.serverName) : null,
	}));
}

/**
 * Open a channel (legacy load_chat.php): the last 100 messages (oldest first),
 * who is currently in the channel and the polling cursors.
 */
export async function openChannel(
	channel: string,
	viewer: ChatActor | null
): Promise<OpenChannelResponse<Date>> {
	assertChannel(channel);
	// Taken before the read: the stream replays whatever commits after it.
	await ensureChatFeed();
	const live = chatHub().cursor();
	const [rows, info, players] = await Promise.all([
		// limit + 1: `hasMore` without an extra empty round trip.
		ChatMessageModel.find(channelFilter(channel))
			.sort({ _id: -1 })
			.limit(CHANNEL_INITIAL_LIMIT + 1)
			.lean<MessageRow[]>(),
		channelServerInfo(channel),
		channelMembers(channel),
	]);
	const hasMore = rows.length > CHANNEL_INITIAL_LIMIT;
	rows.length = Math.min(rows.length, CHANNEL_INITIAL_LIMIT);
	rows.reverse();
	const [{ emotes, items }, maps] = await Promise.all([
		shownTo(rows, viewer).then((shown) => toDtos(shown, channel, viewer)),
		// From the oldest message shown (or the start of history) up to now.
		serverMaps(channel, { since: hasMore ? rows[0]?.createdAt : undefined }),
	]);
	return {
		channel: {
			id: channel,
			map: info.map,
			name: isGlobal(channel) ? "Global" : info.name,
		},
		cursor: {
			after: idOf(rows.at(-1)),
			before: idOf(rows[0]),
			eventsAfter: new Date(),
			live,
		},
		emotes,
		hasMore,
		items,
		...(maps ? { maps } : {}),
		players,
	};
}

/** Map starts of a server channel in a span; Global's map change lines. */
function serverMaps(
	channel: string,
	span: MapChangeSpan
): Promise<ChatMapChangeDto[] | undefined> {
	return mapChangesIn(channel, span);
}

/** When the message a history page starts below was written. */
async function messageTime(id: string): Promise<Date> {
	const row = await ChatMessageModel.findById(id, { createdAt: 1 }).lean<{
		createdAt: Date;
	} | null>();
	// A removed line: its id still holds the second it was written in.
	return (
		row?.createdAt ?? new Date(new ObjectId(id).getTimestamp().getTime() + 999)
	);
}

export interface MessagesQuery {
	/** Return messages newer than this id (polling, oldest first). */
	after?: string;
	/** Return messages older than this id (history, oldest first). */
	before?: string;
	/** With `after`: also return join/leave events after this time. */
	eventsAfter?: Date;
	limit?: number;
}

/**
 * Poll for new messages (`after`) or page back through history (`before`)
 * (legacy load_chat_history.php direction new/old).
 */
export async function listMessages(
	channel: string,
	query: MessagesQuery,
	viewer: ChatActor | null
): Promise<MessagesResponse<Date>> {
	assertChannel(channel);
	const limit = Math.min(query.limit ?? CHANNEL_PAGE_LIMIT, CHANNEL_PAGE_LIMIT);
	const base = channelFilter(channel);
	let rows: MessageRow[];
	// limit + 1 rows: the extra one only tells whether more exist.
	if (query.before) {
		rows = await ChatMessageModel.find({
			...base,
			_id: { $lt: new ObjectId(query.before) },
		})
			.sort({ _id: -1 })
			.limit(limit + 1)
			.lean<MessageRow[]>();
	} else if (query.after) {
		rows = await ChatMessageModel.find({
			...base,
			_id: { $gt: new ObjectId(query.after) },
		})
			.sort({ _id: 1 })
			.limit(limit + 1)
			.lean<MessageRow[]>();
	} else {
		rows = await ChatMessageModel.find(base)
			.sort({ _id: -1 })
			.limit(limit + 1)
			.lean<MessageRow[]>();
	}
	const hasMore = rows.length > limit;
	rows.length = Math.min(rows.length, limit);
	if (!query.after) {
		rows.reverse();
	}
	const wantEvents = !query.before && query.eventsAfter !== undefined;
	const [{ emotes, items }, events, maps, players] = await Promise.all([
		shownTo(rows, viewer).then((shown) => toDtos(shown, channel, viewer)),
		wantEvents && query.eventsAfter
			? presenceDtos(channel, query.eventsAfter)
			: Promise.resolve([]),
		pageMaps(channel, query, wantEvents, hasMore ? rows[0] : undefined),
		// A poll also refreshes who is in the channel.
		wantEvents ? sharedChannelMembers(channel) : undefined,
	]);
	return {
		cursor: {
			after: idOf(rows.at(-1)) ?? query.after ?? null,
			before: idOf(rows[0]) ?? query.before ?? null,
			eventsAfter: wantEvents
				? eventsCursor(query.eventsAfter ?? null, events, maps)
				: null,
		},
		emotes,
		events,
		hasMore,
		items,
		...(maps ? { maps } : {}),
		...(players ? { players } : {}),
	};
}

/**
 * Map starts of a read: an older page gets the ones between its oldest
 * message (or the start of history) and the message it pages below; a poll
 * gets the ones after `eventsAfter`.
 */
async function pageMaps(
	channel: string,
	query: MessagesQuery,
	wantEvents: boolean,
	oldest: MessageRow | undefined
): Promise<ChatMapChangeDto[] | undefined> {
	if (query.before) {
		const before = await messageTime(query.before);
		return serverMaps(channel, { before, since: oldest?.createdAt });
	}
	if (wantEvents && query.eventsAfter) {
		return serverMaps(channel, { after: query.eventsAfter });
	}
	return undefined;
}

/**
 * Where the next poll continues for join/leave lines and map starts: the
 * newest of both. A cut-off join/leave page keeps its own place, so no line
 * between it and a later map start is skipped.
 */
function eventsCursor(
	from: Date | null,
	events: ChatPresenceDto[],
	maps: ChatMapChangeDto[] | undefined
): Date | null {
	const lastEventAt = events.at(-1)?.at ?? null;
	if (events.length >= CHANNEL_PAGE_LIMIT) {
		return lastEventAt;
	}
	const times = [from, lastEventAt, maps?.at(-1)?.at ?? null].filter(
		(t): t is Date => t !== null
	);
	return times.length > 0
		? new Date(Math.max(...times.map((t) => t.getTime())))
		: null;
}

/** Post a web chat message (legacy chat_post.php). */
export async function postMessage(
	actor: ChatActor,
	channel: string,
	message: string
): Promise<PostMessageResponse<Date>> {
	assertChannel(channel);
	if (!message) {
		throw new ChatError(400, "EMPTY_MESSAGE", "Message is empty.");
	}
	const info = await channelServerInfo(channel);
	if (!isGlobal(channel) && hasChatServerDirectory() && !info.server) {
		throw new ChatError(404, "CHANNEL_NOT_FOUND", "Unknown chat channel.");
	}
	const doc = await ChatMessageModel.create({
		channel,
		global: isGlobal(channel),
		map: info.map,
		message,
		serverName: info.name,
		steamId: actor.steamId,
		userId: new ObjectId(actor.userId),
		web: true,
	});
	const { emotes, items } = await toDtos(
		[doc.toObject() as MessageRow],
		channel,
		actor
	);
	return { emotes, item: items[0] as ChatMessageDto };
}

/** Moderation: remove a chat message. */
export async function deleteMessage(id: string): Promise<void> {
	const { deletedCount } = await ChatMessageModel.deleteOne({
		_id: new ObjectId(id),
	});
	if (deletedCount !== 1) {
		throw new ChatError(404, "NOT_FOUND", "Message not found.");
	}
}

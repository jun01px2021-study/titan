// Numbered agent name tags (#384): the first 100 different players who join a
// Titan server while an event with the tag `agent-tags` runs each get the name
// tag "Agent 001" to "Agent 100", in the order they joined. Off unless staff
// switch it on (./raid-tag.ts).
//
// A number is the next free one, written in the transaction that gives the
// item. The unique keys of `event_agent_tags` (event and number, event and
// player) decide a race: who comes second takes the number after it, and a
// player who has one gets no other. So no number is given twice or left out.
// The rows stay, also when an account is deleted. The dates of a repeating
// event share one 100, because an edit of the series makes its dates anew.
import {
	AGENT_TAGS_TAG_RE,
	AGENT_TAGS_TOTAL,
	type AgentTagsLeft,
	agentName,
} from "@hype/contracts/agent-tags";
import type { ItemSource } from "@hype/contracts/item-source";
import {
	EventAgentTagModel,
	EventModel,
	GameServerModel,
	type mongoose,
	StoreItemModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import { logGameError } from "../game/core/log";
import type { GameServerCtx } from "../game/core/types";
import { itemRefs, recordFound } from "../inventory/found";
import { grantItems } from "../inventory/items";
import {
	type CatalogItemDef,
	ensureReleasedItems,
} from "../inventory/released-items";
import { raidServerOf } from "../legends/raid-schedule";
import { VISIBLE } from "./access";
import { DAY_MS, effectiveEnd } from "./schedule";

type Id = mongoose.Types.ObjectId;

/** Every join asks: the events are read at most this often. */
const CACHE_MS = 30_000;
/** Players at once conflict on the next number: retried with backoff. */
const TX = { maxRetries: 20 };
/** How often a player goes on to the next number when another took theirs. */
const ATTEMPTS = 20;

/** Legacy ids 14401 to 14500 are "Agent 001" to "Agent 100". */
export const AGENT_TAG_FIRST_ID = 14_401;

/** The name tag of one number. No shop sells it, and it stays with its player. */
export const agentTagItem = (number: number): CatalogItemDef => ({
	description: `Player ${number} of the first ${AGENT_TAGS_TOTAL} who joined an event on a Titan server.`,
	// The colour of the name in game and on the site.
	function: "4FB3D9",
	image: "images/items/name_tag.png",
	legacyId: AGENT_TAG_FIRST_ID + number - 1,
	locked: true,
	name: `Name Tag: ${agentName(number)}`,
	price: 0,
	quality: "Mythic",
	type: "Limited Name Tag",
});

interface AgentEventRow {
	_id: Id;
	endAt?: Date | null;
	parentId?: Id | null;
	serverIp?: string | null;
	startAt: Date;
	title: string;
}

export interface AgentEvent {
	/** Its server, or "" for every Titan server. */
	address: string;
	endsAt: Date;
	id: Id;
	/** The first event of a series, or the event itself. */
	rootId: Id;
	startsAt: Date;
	title: string;
}

/** One player joining a server. */
export interface AgentJoin {
	at: Date;
	server: Pick<GameServerCtx, "address" | "trust">;
	steamId: string;
	userId: Id;
}

/** Approved events with agent name tags that run now or start within a day. */
async function loadEvents(now: Date): Promise<AgentEvent[]> {
	const rows = await EventModel.find(
		{
			...VISIBLE,
			// An all-day event (endAt == startAt) runs 24 h from its start.
			$or: [
				{ endAt: { $gt: now } },
				{ startAt: { $gt: new Date(now.getTime() - DAY_MS) } },
			],
			startAt: { $lte: new Date(now.getTime() + DAY_MS) },
			tags: { $regex: AGENT_TAGS_TAG_RE },
		},
		{ endAt: 1, parentId: 1, serverIp: 1, startAt: 1, title: 1 }
	)
		.sort({ startAt: 1, _id: 1 })
		.limit(100)
		.lean<AgentEventRow[]>();
	if (rows.length === 0) {
		return [];
	}
	const registry = await GameServerModel.find({}, { address: 1 }).lean<
		{ address: string }[]
	>();
	const servers = registry.map(({ address }) => ({ address, name: "" }));
	return rows.flatMap((row): AgentEvent[] => {
		const serverIp = row.serverIp ?? "";
		const server = raidServerOf(serverIp, servers);
		if (serverIp.trim() !== "" && !server) {
			return [];
		}
		return [
			{
				address: server?.address ?? "",
				endsAt: effectiveEnd(row),
				id: row._id,
				rootId: row.parentId ?? row._id,
				startsAt: row.startAt,
				title: row.title,
			},
		];
	});
}

let cache: { at: number; events: Promise<AgentEvent[]> } | null = null;

/** The events, at most CACHE_MS old. A failed read keeps the ones it knew. */
function currentEvents(now: Date): Promise<AgentEvent[]> {
	if (!cache || now.getTime() - cache.at > CACHE_MS) {
		const last = cache?.events ?? Promise.resolve([]);
		cache = {
			at: now.getTime(),
			events: loadEvents(now).catch((error: unknown) => {
				logGameError("[events] agent name tags: event read failed", error);
				return last;
			}),
		};
	}
	return cache.events;
}

/** Drops the cache. For tests, which add events and join at once. */
export function forgetAgentEvents(): void {
	cache = null;
}

/** "Every Titan server" and an event's own server; never one of the community. */
const countsFor = (event: AgentEvent, { at, server }: AgentJoin): boolean =>
	event.startsAt.getTime() <= at.getTime() &&
	at.getTime() < event.endsAt.getTime() &&
	(event.address === "" || event.address === server.address);

/** The number after the highest given out; they have no gaps. */
async function nextNumber(eventId: Id): Promise<number> {
	const last = await EventAgentTagModel.findOne({ eventId }, { number: 1 })
		.sort({ number: -1 })
		.lean<{ number: number }>();
	return (last?.number ?? 0) + 1;
}

/** The store item of a number, added to the catalog the first time. */
async function tagItemId(number: number): Promise<Id> {
	const def = agentTagItem(number);
	await ensureReleasedItems([def]);
	const row = await StoreItemModel.findOne(
		{ legacyId: def.legacyId, type: def.type },
		{ _id: 1 }
	).lean<{ _id: Id }>();
	if (!row) {
		throw new Error(`no store item for ${def.name}`);
	}
	return row._id;
}

/** The number, the item and the one notice of it: all of them or none. */
function writeTag(
	event: AgentEvent,
	{ steamId, userId }: AgentJoin,
	number: number,
	itemId: Id
): Promise<void> {
	const eventId = event.rootId;
	const earned: ItemSource = {
		id: String(eventId),
		kind: "agent-tag",
		name: event.title,
	};
	return withTransaction(async (session) => {
		await EventAgentTagModel.create([{ eventId, number, steamId, userId }], {
			session,
		});
		const ids = await grantItems({ steamId, userId }, itemId, 1, session, {
			cause: {
				activity: earned.kind,
				earned,
				// A hundred of them in a row are no news for the chat on all servers.
				news: false,
				origin: "reward",
				ref: { id: eventId, type: "Event" },
			},
		});
		await recordFound(
			{
				earned,
				method: "reward",
				recipients: [{ refs: itemRefs(ids, itemId), steamId, userId }],
			},
			session
		);
	}, TX);
}

/**
 * Gives the player the next number of the event, unless they have one or all
 * are given out. Returns the number they got, or null. Safe to run at the same
 * time in several places.
 */
export async function giveAgentTag(
	event: AgentEvent,
	join: AgentJoin
): Promise<number | null> {
	const eventId = event.rootId;
	for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
		// biome-ignore lint/performance/noAwaitInLoops: each try takes the number after the last one given
		const had = await EventAgentTagModel.exists({
			eventId,
			userId: join.userId,
		});
		if (had) {
			return null;
		}
		const number = await nextNumber(eventId);
		if (number > AGENT_TAGS_TOTAL) {
			return null;
		}
		const itemId = await tagItemId(number);
		try {
			await writeTag(event, join, number, itemId);
			return number;
		} catch (error) {
			if (!isDuplicateKeyError(error)) {
				throw error;
			}
		}
	}
	throw new Error(`agent name tags: no free number after ${ATTEMPTS} tries`);
}

/** Staff may have taken it off, or the event down, since the last read. */
const stillOn = (event: AgentEvent) =>
	EventModel.exists({
		...VISIBLE,
		_id: event.id,
		tags: { $regex: AGENT_TAGS_TAG_RE },
	});

/** Joins of this process wait for each other, so they are numbered in order. */
let queue: Promise<unknown> = Promise.resolve();

/** The agent name tags a join earns. Runs once the join itself is saved. */
export async function agentTagsOnJoin(join: AgentJoin): Promise<void> {
	// No items on the word of a community server.
	if (join.server.trust !== "official") {
		return;
	}
	const events = (await currentEvents(new Date())).filter((event) =>
		countsFor(event, join)
	);
	if (events.length === 0) {
		return;
	}
	const turn = queue.then(async () => {
		for (const event of events) {
			// biome-ignore lint/performance/noAwaitInLoops: one event after the other, mostly there is one
			if (await stillOn(event)) {
				await giveAgentTag(event, join);
			}
		}
	});
	queue = turn.catch(() => undefined);
	await turn;
}

/** How many name tags of an event (its series) are left. */
export async function agentTagsLeft(rootId: Id): Promise<AgentTagsLeft> {
	const given = await EventAgentTagModel.countDocuments({ eventId: rootId });
	return {
		left: Math.max(0, AGENT_TAGS_TOTAL - given),
		total: AGENT_TAGS_TOTAL,
	};
}

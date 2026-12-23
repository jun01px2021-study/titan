// Files sent with a ticket from the Discord bot (/bug and /ticket).
//
// The bot passes on what Discord says about each upload; the server fetches
// the bytes itself, from Discord's own file hosts and nowhere else, and keeps
// a copy, because Discord's links run out after a day. What a file is comes
// from its bytes: pictures, short videos and plain text are kept, anything
// else (programs, archives, pages) is left out, whatever it is named. A file
// that is left out never stops the ticket: the player is told which and why.
//
// The copies live in upload storage (MongoDB GridFS today, like the Item
// Designer's sounds). Only the ticket's owner and staff can open them
// (routes/support/tickets.ts).
import { randomUUID } from "node:crypto";
import { hasRole } from "@hype/auth";
import { mongoose } from "@hype/db";

import { gridFsStorage, type UploadStorage } from "../../lib/upload-storage";
import { CASE_STORES, storeOfNumber } from "./cases";
import { supportNotFound } from "./errors";
import type { ObjectIdType } from "./mongo";
import { type FileType, fileTypeOf } from "./ticket-file-type";

/** Files one ticket takes. */
export const TICKET_FILES_MAX = 3;
/** Discord's own limit for a server without boosts. */
export const TICKET_FILE_MAX_BYTES = 10 * 1024 * 1024;
export const TICKET_FILES_BUCKET = "ticket_attachments";

const FETCH_TIMEOUT_MS = 15_000;
const NAME_MAX = 80;
const EXTENSION = /\.[^.]*$/;
const UNSAFE = /[^\w.-]+/g;
const EDGES = /^[-.]+|[-.]+$/g;
/** Where Discord serves uploads; nothing else is ever fetched. */
const DISCORD_FILE_HOSTS = new Set([
	"cdn.discordapp.com",
	"media.discordapp.net",
]);

let storage = gridFsStorage(TICKET_FILES_BUCKET);

/** Swap the store (tests). Returns the previous one. */
export function setTicketFileStorage(next: UploadStorage): UploadStorage {
	const previous = storage;
	storage = next;
	return previous;
}

/** A file as Discord describes it in the command's payload. */
export interface DiscordFile {
	name: string;
	size: number;
	url: string;
}

/** A file in storage, as the ticket keeps it. */
export interface StoredAttachment {
	contentType: string;
	key: string;
	name: string;
	size: number;
}

/** Why a file was left out. */
export type SkipReason = "download" | "size" | "type";

export interface SkippedFile {
	name: string;
	reason: SkipReason;
}

/** What the thread view shows of a stored file. */
export const ticketAttachmentView = (
	ticket: number,
	a: { _id: ObjectIdType; contentType: string; name: string; size: number }
) => ({
	contentType: a.contentType,
	id: String(a._id),
	name: a.name,
	size: a.size,
	url: `/api/support/tickets/${ticket}/attachments/${a._id}`,
});

export function isDiscordFileUrl(value: string): boolean {
	try {
		const url = new URL(value);
		return (
			url.protocol === "https:" &&
			url.port === "" &&
			DISCORD_FILE_HOSTS.has(url.hostname)
		);
	} catch {
		return false;
	}
}

/** Letters, digits, dot, dash and underscore, with the extension of the real type. */
export function cleanFileName(name: string, type: FileType): string {
	const stem = name
		.replace(EXTENSION, "")
		.normalize("NFKD")
		.replace(UNSAFE, "-")
		.replace(EDGES, "")
		.slice(0, NAME_MAX);
	return `${stem || "file"}.${type.extension}`;
}

/** The body, or null as soon as it is longer than `max`. */
async function readAtMost(
	res: Response,
	max: number
): Promise<Uint8Array<ArrayBuffer> | null> {
	if (Number(res.headers.get("content-length") ?? 0) > max || !res.body) {
		await res.body?.cancel();
		return null;
	}
	const chunks: Uint8Array[] = [];
	let size = 0;
	for await (const chunk of res.body) {
		size += chunk.byteLength;
		if (size > max) {
			return null;
		}
		chunks.push(chunk);
	}
	return new Uint8Array(Buffer.concat(chunks));
}

async function storeFile(
	file: DiscordFile,
	doFetch: typeof fetch
): Promise<StoredAttachment | SkipReason> {
	if (file.size > TICKET_FILE_MAX_BYTES) {
		return "size";
	}
	if (!isDiscordFileUrl(file.url)) {
		return "download";
	}
	let bytes: Uint8Array | null;
	try {
		const res = await doFetch(file.url, {
			redirect: "error",
			signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
		});
		if (!res.ok) {
			return "download";
		}
		bytes = await readAtMost(res, TICKET_FILE_MAX_BYTES);
	} catch {
		return "download";
	}
	if (!bytes) {
		return "size";
	}
	const type = fileTypeOf(bytes, file.name);
	if (!type) {
		return "type";
	}
	const key = randomUUID();
	await storage.put(key, bytes, { contentType: type.contentType });
	return {
		contentType: type.contentType,
		key,
		name: cleanFileName(file.name, type),
		size: bytes.length,
	};
}

/** Fetch and keep the files; one that cannot be kept is listed in `skipped`. */
export async function storeDiscordFiles(
	files: readonly DiscordFile[],
	doFetch: typeof fetch = fetch
): Promise<{ skipped: SkippedFile[]; stored: StoredAttachment[] }> {
	const skipped: SkippedFile[] = [];
	const stored: StoredAttachment[] = [];
	for (const file of files) {
		// biome-ignore lint/performance/noAwaitInLoops: one file in memory at a time
		const result = await storeFile(file, doFetch);
		if (typeof result === "string") {
			skipped.push({ name: file.name, reason: result });
		} else {
			stored.push(result);
		}
	}
	return { skipped, stored };
}

/** Remove stored files whose ticket was not made after all. */
export async function dropStoredFiles(
	files: readonly StoredAttachment[]
): Promise<void> {
	await Promise.all(files.map((file) => storage.delete(file.key)));
}

/** One file of a ticket, for its owner and staff; not found for anyone else. */
export async function readTicketFile(
	ticket: number,
	id: string,
	actor: { role: string; userId: string }
): Promise<{
	bytes: Uint8Array<ArrayBuffer>;
	contentType: string;
	name: string;
}> {
	const missing = () => supportNotFound("This file does not exist.");
	const { records } = await storeOfNumber(ticket);
	const doc = await records
		.findOne(
			{ "attachments._id": id, number: ticket },
			{ attachments: 1, userId: 1 }
		)
		.lean();
	const file = doc?.attachments?.find((a) => String(a._id) === id);
	if (
		!(doc && file) ||
		(String(doc.userId) !== actor.userId && !hasRole(actor.role, "mod"))
	) {
		throw missing();
	}
	const bytes = await storage.get(file.key);
	if (!bytes) {
		throw missing();
	}
	return { bytes, contentType: file.contentType, name: file.name };
}

/** A stored file no ticket points at is kept this long (its ticket may be in the making). */
const ORPHAN_AGE_MS = 24 * 3_600_000;

/**
 * Remove files whose ticket is gone (closed tickets are deleted after their
 * retention period, services/retention/ticket-parts.ts) or was never made.
 */
export async function sweepTicketFiles(now = new Date()): Promise<number> {
	const { db } = mongoose.connection;
	if (!db) {
		throw new Error("Ticket files: the database is not connected");
	}
	const files = await db
		.collection<{ filename: string }>(`${TICKET_FILES_BUCKET}.files`)
		.find(
			{ uploadDate: { $lt: new Date(now.getTime() - ORPHAN_AGE_MS) } },
			{ projection: { filename: 1 } }
		)
		.toArray();
	const keys = files.map((file) => file.filename);
	const kept = new Set<unknown>();
	for (const { records } of keys.length > 0 ? Object.values(CASE_STORES) : []) {
		// biome-ignore lint/performance/noAwaitInLoops: two reads once a day
		const found = await records.distinct("attachments.key", {
			"attachments.key": { $in: keys },
		});
		for (const key of found) {
			kept.add(key);
		}
	}
	const orphans = keys.filter((key) => !kept.has(key));
	for (const key of orphans) {
		// biome-ignore lint/performance/noAwaitInLoops: a handful a day at most
		await storage.delete(key);
	}
	return orphans.length;
}

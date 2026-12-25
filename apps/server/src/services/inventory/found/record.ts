// The one writer of the found-items inbox. Every grant that hands a player an
// item outside a live game moment calls `recordFound` inside the grant's own
// transaction, so the entry exists exactly when the item does. Inventory rows
// and flair ids are written with an upsert on the unique key
// { userId, ref.kind, ref.id, method }: a retried or repeated write never
// makes a second entry (and never fails the grant). A won pot lands in the
// winner's inventory, so its entries are inventory rows like any other.
import { FOUND_HEADLINES, type FoundSurface } from "@hype/contracts/found";
import { sourceLine } from "@hype/contracts/item-source";
import { shinyName } from "@hype/contracts/shiny";
import { unusualName } from "@hype/contracts/unusual-effects";
import { FoundEntryModel, mongoose } from "@hype/db";

import { notify } from "../../core/notifications";
import type {
	ClientSession,
	FoundBatch,
	FoundNotice,
	FoundOwner,
	FoundRecipient,
	FoundRef,
	Id,
} from "./types";
import { displayRefs } from "./view";

/** Machine type of the notification a batch makes. */
export const FOUND_NOTIFICATION_TYPE = "items.found";

/** Where the notification links when it is about more than a single item. */
export const FOUND_HREF = "/inventory?new=1";

/**
 * A single item: its own window, where it can be opened or worn at once
 * (#2030). Several, or a flair, which has no window: all that is new.
 */
function foundHref(refs: readonly FoundRef[]): string {
	const [only] = refs;
	return refs.length === 1 && only?.kind === "item"
		? `/inventory/me?inspect=${only.id}`
		: FOUND_HREF;
}

const toObjectId = (id: Id) =>
	typeof id === "string" ? new mongoose.Types.ObjectId(id) : id;

/** A gift is told by its giver: it never carries what somebody did for it. */
const earnedOf = ({ earned, method }: FoundBatch) =>
	method === "gift" ? null : (earned ?? null);

/**
 * Default text: the method's headline, then the item (and how many more) and
 * what the player did for it.
 */
async function defaultNotice(
	batch: FoundBatch,
	recipient: FoundRecipient,
	session?: ClientSession
): Promise<FoundNotice> {
	const [first] = await displayRefs(
		recipient.refs.slice(0, 1),
		recipient.userId,
		session
	);
	const name = first
		? shinyName(first.shiny, unusualName(first.unusual, first.name))
		: "A new item";
	const more = recipient.refs.length - 1;
	const items = more > 0 ? `${name} and ${more} more` : name;
	const from = batch.method === "gift" ? batch.from?.name : null;
	const earned = earnedOf(batch);
	const told = earned ? `${items}. ${sourceLine(earned)}.` : items;
	return {
		message: from ? `${from} has sent you: ${items}` : told,
		title: FOUND_HEADLINES[batch.method],
		type: FOUND_NOTIFICATION_TYPE,
		...(batch.from?.userId ? { senderId: batch.from.userId } : {}),
	};
}

/** Refs of freshly granted inventory rows of one definition. */
export const itemRefs = (inventoryIds: readonly Id[], itemId: Id): FoundRef[] =>
	inventoryIds.map((id) => ({ id: String(id), itemId, kind: "item" }));

/**
 * An unboxing the player watched where it happened (the website reel or the
 * game's chest panel): written seen on that surface, so neither shows it again.
 */
export const recordUnboxed = (
	owner: FoundOwner,
	refs: readonly FoundRef[],
	surface: FoundSurface,
	session?: ClientSession
): Promise<number> =>
	recordFound(
		{ method: "crate", recipients: [{ ...owner, refs }], seenOn: surface },
		session
	);

const noticeFor = async (
	batch: FoundBatch,
	recipient: FoundRecipient,
	session?: ClientSession
): Promise<FoundNotice> =>
	batch.notice
		? batch.notice(recipient)
		: await defaultNotice(batch, recipient, session);

function entryFields(
	batch: FoundBatch,
	recipient: FoundRecipient,
	ref: FoundRef,
	seen: { at: Date; claimId: mongoose.Types.ObjectId } | null,
	now: Date
) {
	const earned = earnedOf(batch);
	return {
		createdAt: now,
		...(earned ? { earned } : {}),
		...(batch.from
			? {
					from: {
						name: batch.from.name,
						...(batch.from.userId
							? { userId: toObjectId(batch.from.userId) }
							: {}),
					},
				}
			: {}),
		itemId: ref.itemId ? toObjectId(ref.itemId) : null,
		method: batch.method,
		permanent: batch.method === "legacy",
		ref: { id: ref.id, kind: ref.kind },
		steamId: recipient.steamId,
		userId: toObjectId(recipient.userId),
		...(seen
			? {
					claimId: seen.claimId,
					seenAt: seen.at,
					seenOn: batch.seenOn,
				}
			: { seenAt: null, seenOn: null }),
	};
}

/**
 * Write the entries of one grant (inside its transaction: pass `session`) and
 * one `items` notification per recipient who got new unseen entries. Returns
 * how many entries were new.
 */
export async function recordFound(
	batch: FoundBatch,
	session?: ClientSession,
	now: Date = new Date()
): Promise<number> {
	const seen = batch.seenOn
		? { at: now, claimId: new mongoose.Types.ObjectId() }
		: null;
	// One bulk write for every recipient; op index -> recipient index.
	const owners: number[] = [];
	const ops = batch.recipients.flatMap((recipient, r) =>
		recipient.refs.map((ref) => {
			owners.push(r);
			const doc = entryFields(batch, recipient, ref, seen, now);
			return {
				updateOne: {
					filter: {
						method: batch.method,
						"ref.id": ref.id,
						"ref.kind": ref.kind,
						userId: doc.userId,
					},
					update: { $setOnInsert: doc },
					upsert: true,
				},
			};
		})
	);
	if (ops.length === 0) {
		return 0;
	}
	const res = await FoundEntryModel.bulkWrite(ops, {
		ordered: true,
		...(session ? { session } : {}),
	});
	const created = new Map<number, number>();
	for (const index of Object.keys(res.upsertedIds ?? {})) {
		const r = owners[Number(index)] ?? -1;
		created.set(r, (created.get(r) ?? 0) + 1);
	}
	const total = res.upsertedCount;
	if (seen || batch.silent) {
		return total;
	}
	for (const [r, count] of created) {
		const recipient = batch.recipients[r];
		if (!recipient) {
			continue;
		}
		// biome-ignore lint/performance/noAwaitInLoops: one notification per recipient in the grant's transaction
		const text = await noticeFor(batch, recipient, session);
		await notify(
			{
				category: "items",
				href: text.href ?? foundHref(recipient.refs),
				message: text.message,
				payload: { ...text.payload, found: count, method: batch.method },
				recipientId: recipient.userId,
				...(text.senderId ? { senderId: text.senderId } : {}),
				title: text.title,
				type: text.type,
			},
			session
		);
	}
	return total;
}

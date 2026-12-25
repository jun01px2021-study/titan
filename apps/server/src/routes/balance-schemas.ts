// zod schemas the public and the staff routes of the weapon lists share
// (titantf/titan#1706): ./balance.ts, ./servers/admin/balance*.ts.
import {
	BALANCE_ATTRIBUTES_MAX,
	BALANCE_LIST_IDS,
	BALANCE_TEXT_MAX,
} from "@hype/contracts/balance/lists";
import { balanceAttribute } from "@hype/contracts/balance/schemas";
import { BALANCE_SUGGESTION_STATUSES } from "@hype/contracts/balance/suggestions";
import { z } from "zod";

/* -------------------------------- requests -------------------------------- */

export const versionNumber = z.number().int().min(0);
export const listParam = z.object({ list: z.enum(BALANCE_LIST_IDS) });
export const weaponId = z.string().min(1).max(63);

/** Every attribute the weapon is to have; of a subtitle, its text. */
export const attributesBody = z
	.array(
		z.object({
			name: z.string().trim().min(1).max(63),
			value: z.string().trim().min(1).max(BALANCE_TEXT_MAX),
		})
	)
	.max(BALANCE_ATTRIBUTES_MAX);

/* -------------------------------- responses ------------------------------- */

export const attribute = balanceAttribute;
export const change = z.object({
	attributes: z.array(attribute),
	id: z.string(),
	/** Why the weapon is banned; only in a ban list. */
	reason: z.string().optional(),
});

/** What the staff routes answer after a change. */
export const listResponse = z.object({
	changes: z.array(change),
	servers: z.array(
		z.object({
			hostname: z.string(),
			id: z.string(),
			loadedAt: z.string(),
			version: versionNumber,
		})
	),
	version: versionNumber,
});

export const suggestionResponse = z.object({
	accepted: z.array(attribute).nullable(),
	after: z.array(attribute),
	author: z.object({
		avatar: z.string(),
		id: z.string(),
		level: z.number(),
		name: z.string(),
		nameColor: z.string(),
		rebirths: z.number().int().min(1).optional(),
		steamId: z.string().nullable(),
	}),
	before: z.array(attribute),
	closesAt: z.string(),
	createdAt: z.string(),
	decidedAt: z.string().nullable(),
	downvotes: z.number().int(),
	editableUntil: z.string(),
	edited: z
		.object({
			after: z.array(attribute),
			at: z.string(),
			before: z.array(attribute),
			reason: z.string(),
		})
		.nullable(),
	id: z.string(),
	list: z.enum(BALANCE_LIST_IDS),
	myVote: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
	note: z.string(),
	reason: z.string(),
	status: z.enum(BALANCE_SUGGESTION_STATUSES),
	upvotes: z.number().int(),
	version: versionNumber.nullable(),
	weapon: z.object({ id: z.string(), name: z.string() }),
});

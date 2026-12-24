// Titles as items (#945): THE one place that hands out and takes back the
// titles the site gives by key (`@hype/contracts/title-keys`: a staff role,
// Titan+, a donor level, a season result...). Role sync, the season handover
// and the backfill call these; nothing else writes TitleGrant, but for the
// one-time ./history-backfill.ts.
//
// A title is a store item of type "Player Title" with a `titleKey`. Handing
// it out makes one copy through the item gateway, opens a TitleGrant row and
// tells the player, all in one transaction. Taking it back closes the row,
// ends the copy (history event "revoked"), unequips it and tells nobody.
// Both are idempotent: a second grant or a second revoke changes nothing.
// A board title has one item for all its holders (`oneItem`, ./one-item.ts).
import { DomainError } from "@hype/contracts/errors";
import {
	TITLE_ITEM_IMAGE,
	TITLE_ITEM_TYPE,
	TITLE_NAME_PREFIX,
	titleText,
} from "@hype/contracts/player-titles";
import {
	titleItemDescription,
	titleItemQuality,
} from "@hype/contracts/title-item-info";
import { isCommunityTitleKey, isTitleKey } from "@hype/contracts/title-keys";
import {
	cleanItemName,
	InventoryItemModel,
	type ItemHistoryOrigin,
	mongoose,
	ProfileModel,
	StoreItemModel,
	TitleGrantModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import { notify } from "../core/notifications";
import { createCopies, endCopy } from "../inventory/item-gateway";
import { pruneLoadout } from "../inventory/loadout";
import { invalidateItemCaches } from "../inventory/staff-items/audit";
import { GRANT_REF, passOnTitleItem } from "./one-item";

type ObjectId = mongoose.Types.ObjectId;
type ClientSession = mongoose.ClientSession;
type Id = string | ObjectId;

const HEX_COLOUR = /^#?([0-9a-f]{6})$/i;
const DEFINITION_FIELDS = { function: 1, name: 1, titleKey: 1, type: 1 };

const oid = (id: Id): ObjectId =>
	typeof id === "string" ? new mongoose.Types.ObjectId(id) : id;

/** The store item of a title key, as the grants read it. */
export interface TitleDefinition {
	_id: ObjectId;
	/** The colour, 6 hex digits. */
	function?: string | null;
	name: string;
	titleKey?: string | null;
	type?: string | null;
}

export interface EnsureGrantInput {
	/** Staff member when staff gave it by hand. */
	actorId?: Id;
	key: string;
	/**
	 * The title is one item that goes from holder to holder (#843): hand on the
	 * copy of the last grant with one of these sources instead of making one.
	 */
	oneItem?: readonly string[];
	/** History origin of the copy. Default `reward`. */
	origin?: ItemHistoryOrigin;
	/** Run inside this session (joins its transaction). */
	session?: ClientSession;
	/** No notification (a backfill of titles players already had). */
	silent?: boolean;
	/** What gave it, kept on the grant: "role-sync", "staff", "season"... */
	source: string;
	userId: Id;
}

/**
 * `granted`: a copy was made now. `held`: the player already had an open
 * grant; nothing changed. `missing`: no store item has this key yet, or it is
 * a community title that no staff member gives (#192).
 */
export type EnsureGrantResult =
	| { serial: number | null; status: "granted" }
	| { serial: number | null; status: "held" }
	| { status: "missing" };

export interface RevokeGrantInput {
	/** Staff member when staff took it back by hand. */
	actorId?: Id;
	key: string;
	session?: ClientSession;
	userId: Id;
}

export interface TitleDefinitionInput {
	/** 6 hex digits, with or without "#". */
	color: string;
	key: string;
	quality?: string;
	/** The title as players read it; the item is named "Title: <text>". */
	text: string;
}

function assertTitleKey(key: string): void {
	if (!isTitleKey(key)) {
		throw new DomainError(
			400,
			"TITLE_KEY_UNKNOWN",
			`"${key}" is not a title key.`
		);
	}
}

/** The store item of `key`, or null when there is none yet. */
export async function findTitleDefinition(
	key: string,
	session?: ClientSession
): Promise<TitleDefinition | null> {
	assertTitleKey(key);
	// `$type` as in the partial unique index, so the query can use it.
	return await StoreItemModel.findOne(
		{ titleKey: { $eq: key, $type: "string" } },
		DEFINITION_FIELDS,
		{ session }
	).lean<TitleDefinition>();
}

const openGrantFilter = (key: string, userId: Id) => ({
	key,
	removedAt: { $type: "null" as const },
	userId: oid(userId),
});

function openGrant(key: string, userId: Id, session?: ClientSession) {
	return TitleGrantModel.findOne(
		openGrantFilter(key, userId),
		{ serial: 1 },
		{ session }
	).lean<{ _id: ObjectId; serial?: number | null }>();
}

/** The keys of the titles `userId` holds now. */
export async function activeTitleKeys(
	userId: Id,
	session?: ClientSession
): Promise<string[]> {
	const rows = await TitleGrantModel.find(
		{ removedAt: { $type: "null" }, userId: oid(userId) },
		{ key: 1 },
		{ session }
	).lean<{ key: string }[]>();
	return rows.map((row) => row.key).sort();
}

/** Make a new copy of the title for `to`; its serial. */
async function newTitleCopy(
	input: EnsureGrantInput,
	itemId: ObjectId,
	grantId: ObjectId,
	to: { steamId: string; userId: ObjectId },
	session: ClientSession
): Promise<number | null> {
	const [ids] = await createCopies(
		[{ itemId, owner: to, quantity: 1 }],
		{
			activity: "title",
			...(input.actorId ? { actorId: input.actorId } : {}),
			feed: false,
			origin: input.origin ?? "reward",
			ref: { id: grantId, type: GRANT_REF },
		},
		session
	);
	const copyId = ids?.[0];
	const copy = copyId
		? await InventoryItemModel.findById(
				copyId,
				{ serial: 1 },
				{ session }
			).lean<{
				serial?: number | null;
			}>()
		: null;
	return copy?.serial ?? null;
}

async function grantIn(
	input: EnsureGrantInput,
	def: TitleDefinition,
	session: ClientSession
): Promise<EnsureGrantResult> {
	const userId = oid(input.userId);
	const open = await openGrant(input.key, userId, session);
	if (open) {
		return { serial: open.serial ?? null, status: "held" };
	}
	// The open grant first: the unique index stops a racing second grant
	// here, before it makes a copy.
	const grantId = new mongoose.Types.ObjectId();
	await TitleGrantModel.create(
		[
			{
				_id: grantId,
				grantedAt: new Date(),
				key: input.key,
				removedAt: null,
				serial: null,
				source: input.source,
				userId,
			},
		],
		{ session }
	);
	const profile = await ProfileModel.findOne(
		{ userId },
		{ steamId: 1 },
		{ session }
	).lean<{ steamId?: string | null }>();
	const to = { steamId: profile?.steamId ?? "", userId };
	const passedOn = input.oneItem
		? await passOnTitleItem(
				{
					grantId,
					itemId: def._id,
					key: input.key,
					sources: input.oneItem,
					to,
				},
				session
			)
		: null;
	const serial =
		passedOn ?? (await newTitleCopy(input, def._id, grantId, to, session));
	await TitleGrantModel.updateOne(
		{ _id: grantId },
		{ $set: { serial } },
		{ session }
	);
	if (!input.silent) {
		await notify(
			{
				category: "activity",
				href: "/inventory",
				message: `The title ${titleText(cleanItemName(def.name))} is in your inventory.`,
				payload: { itemId: String(def._id), key: input.key },
				recipientId: userId,
				title: "New title",
				type: "title.granted",
			},
			session
		);
	}
	return { serial, status: "granted" };
}

/**
 * A community title (#192) is only ever given by hand: a contract, a campaign
 * or a job that names one gives nothing.
 */
const notByHand = ({ actorId, key, source }: EnsureGrantInput): boolean =>
	isCommunityTitleKey(key) && !(actorId && source === "staff");

/**
 * Give `userId` the title of `key` unless they hold it. One copy, one open
 * grant and one notification, in one transaction; a second call (or a
 * racing one) changes nothing and answers `held`.
 */
export async function ensureGrant(
	input: EnsureGrantInput
): Promise<EnsureGrantResult> {
	const def = await findTitleDefinition(input.key, input.session);
	if (!def || notByHand(input)) {
		return { status: "missing" };
	}
	try {
		return await withTransaction((session) => grantIn(input, def, session), {
			session: input.session,
		});
	} catch (error) {
		// A racing grant won the unique index. Inside the caller's
		// transaction the error is theirs to handle.
		if (input.session?.inTransaction() || !isDuplicateKeyError(error)) {
			throw error;
		}
		const open = await openGrant(input.key, input.userId);
		if (!open) {
			throw error;
		}
		return { serial: open.serial ?? null, status: "held" };
	}
}

const copyFilter = (
	userId: ObjectId,
	serial: number | null | undefined,
	def: TitleDefinition | null
): Record<string, unknown> | null => {
	if (serial) {
		return { serial, userId };
	}
	return def ? { itemId: def._id, userId } : null;
};

/**
 * Take the title of `key` back from `userId`: close the grant, end the copy
 * (history event "revoked") and unequip it. No notification. False when
 * there was no open grant.
 */
export function revokeGrant(input: RevokeGrantInput): Promise<boolean> {
	assertTitleKey(input.key);
	const userId = oid(input.userId);
	return withTransaction(
		async (session) => {
			const grant = await TitleGrantModel.findOneAndUpdate(
				openGrantFilter(input.key, userId),
				{ $set: { removedAt: new Date() } },
				{ returnDocument: "after", session }
			).lean<{ _id: ObjectId; serial?: number | null }>();
			if (!grant) {
				return false;
			}
			const def = await findTitleDefinition(input.key, session);
			const filter = copyFilter(userId, grant.serial, def);
			if (filter) {
				await endCopy(
					filter,
					{
						...(input.actorId ? { actorId: input.actorId } : {}),
						event: "revoked",
						ref: { id: grant._id, type: GRANT_REF },
						via: "title",
					},
					session
				);
			}
			if (def) {
				await pruneLoadout(userId, { itemIds: [def._id], session });
			}
			return true;
		},
		{ session: input.session }
	);
}

/**
 * The store item of `key`, made when there is none: type "Player Title",
 * price 0, not tradable, marketable or giftable, named "Title: <text>",
 * the colour as its function, the name tag as its picture, the quality and
 * description of its key (#1281, contracts/title-item-info.ts). An existing
 * one is returned as it is (staff own its name and colour from then on).
 * In `session` a racing title of the same key is the caller's to handle.
 */
export async function ensureTitleDefinition(
	input: TitleDefinitionInput,
	session?: ClientSession
): Promise<TitleDefinition> {
	const existing = await findTitleDefinition(input.key, session);
	if (existing) {
		return existing;
	}
	const color = HEX_COLOUR.exec(input.color.trim())?.[1]?.toUpperCase();
	const text = input.text.trim();
	if (!(color && text)) {
		throw new DomainError(
			400,
			"TITLE_DEFINITION_INVALID",
			"A title needs its text and a colour of 6 hex digits."
		);
	}
	const def = {
		function: color,
		name: `${TITLE_NAME_PREFIX}${text}`,
		titleKey: input.key,
		type: TITLE_ITEM_TYPE,
	};
	try {
		const doc = new StoreItemModel({
			...def,
			description: titleItemDescription(input.key),
			image: TITLE_ITEM_IMAGE,
			isGiftable: false,
			isMarketable: false,
			isTradable: false,
			price: 0,
			quality: input.quality ?? titleItemQuality(input.key),
		});
		await doc.save({ session });
		invalidateItemCaches();
		return { _id: doc._id, ...def };
	} catch (error) {
		const raced =
			isDuplicateKeyError(error) && !session
				? await findTitleDefinition(input.key)
				: null;
		if (!raced) {
			throw error;
		}
		return raced;
	}
}

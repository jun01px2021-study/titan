// Community titles in the admin portal (#192): Community Manager, Map
// Designer... The owners give one to a player, take it back and add a title
// to the list, each with a reason. Every change writes its staff log line in
// the same transaction, so there is no change without one.
//
// A community title is a label. It is a title item like the others
// (./grants.ts): nothing here or anywhere else writes a role, a staff grant
// or a game flag for one, and no code may read one to decide what a player
// can do.
import type {
	CommunityTitle,
	CommunityTitleInput,
	PlayerCommunityTitles,
} from "@hype/contracts/community-titles";
import { DomainError } from "@hype/contracts/errors";
import { TITLE_ITEM_TYPE, titleText } from "@hype/contracts/player-titles";
import { communityTitleKey } from "@hype/contracts/title-keys";
import {
	cleanItemName,
	mongoose,
	StoreItemModel,
	TitleGrantModel,
} from "@hype/db";
import { withTransaction } from "@hype/db/lib/tx";

import { logStaffAction, type StaffActor } from "../admin/logs";
import { invalidateItemCaches } from "../inventory/staff-items/audit";
import {
	type CommunityTitleItem,
	communityTitleItems,
	titleWords,
} from "./community-title-items";
import { refreshGameTitles } from "./game-tag";
import {
	ensureGrant,
	ensureTitleDefinition,
	findTitleDefinition,
	revokeGrant,
} from "./grants";

const KEY_PREFIX = "community.";

/** `TitleGrant.source` of a title staff gave by hand. */
const STAFF_SOURCE = "staff";

/** Who gets or loses a title: `label` names them in the staff log. */
export interface TitleTarget {
	id: string;
	label: string;
	steamId?: string;
}

interface TitleChange {
	by: StaffActor;
	reason: string;
	target: TitleTarget;
	/** The part of the title's key after "community.": "map-designer". */
	title: string;
}

const wordsOf = (item: { name: string }): string =>
	titleText(cleanItemName(item.name));

const toView = (item: CommunityTitleItem): CommunityTitle => ({
	itemId: String(item._id),
	look: item.function ?? "",
	name: wordsOf(item),
	title: item.titleKey.slice(KEY_PREFIX.length),
});

/** Every community title, and since when the player holds it. */
export async function playerCommunityTitles(
	userId: string
): Promise<PlayerCommunityTitles> {
	const [items, grants] = await Promise.all([
		communityTitleItems(),
		TitleGrantModel.find(
			{
				removedAt: { $type: "null" },
				userId: new mongoose.Types.ObjectId(userId),
			},
			{ grantedAt: 1, key: 1 }
		).lean<{ grantedAt: Date; key: string }[]>(),
	]);
	const since = new Map(grants.map((row) => [row.key, row.grantedAt]));
	return {
		titles: items.map((item) => ({
			...toView(item),
			since: since.get(item.titleKey)?.toISOString() ?? null,
		})),
	};
}

/** The title of the list, or 404. */
async function listedTitle(title: string, session: mongoose.ClientSession) {
	const key = `${KEY_PREFIX}${title}`;
	const def = await findTitleDefinition(key, session);
	if (!def) {
		throw new DomainError(
			404,
			"COMMUNITY_TITLE_UNKNOWN",
			"This community title is not on the list."
		);
	}
	return { key, words: wordsOf(def) };
}

/** Give a player a community title: one copy in their inventory, not worn. */
export async function giveCommunityTitle({
	by,
	reason,
	target,
	title,
}: TitleChange): Promise<void> {
	await withTransaction(async (session) => {
		const { key, words } = await listedTitle(title, session);
		const { status } = await ensureGrant({
			actorId: by.id,
			key,
			session,
			source: STAFF_SOURCE,
			userId: target.id,
		});
		if (status !== "granted") {
			throw new DomainError(
				409,
				"COMMUNITY_TITLE_HELD",
				`This player already has the title ${words}.`
			);
		}
		await logStaffAction(
			by,
			`gave ${target.label} the community title ${words} (${reason})`,
			{ session }
		);
	});
	await refreshGameTitles([target.steamId]);
}

/** Take a community title back: its copy is gone and nobody shows it. */
export async function takeCommunityTitle({
	by,
	reason,
	target,
	title,
}: TitleChange): Promise<void> {
	await withTransaction(async (session) => {
		const { key, words } = await listedTitle(title, session);
		const taken = await revokeGrant({
			actorId: by.id,
			key,
			session,
			userId: target.id,
		});
		if (!taken) {
			throw new DomainError(
				404,
				"COMMUNITY_TITLE_NOT_HELD",
				`This player does not have the title ${words}.`
			);
		}
		await logStaffAction(
			by,
			`took the community title ${words} from ${target.label} (${reason})`,
			{ session }
		);
	});
	await refreshGameTitles([target.steamId]);
}

/** Whether a title item already shows these words, a staff title included. */
async function wordsTaken(
	name: string,
	session: mongoose.ClientSession
): Promise<boolean> {
	const words = titleWords(name);
	const titles = await StoreItemModel.find(
		{ type: TITLE_ITEM_TYPE },
		{ name: 1 },
		{ session }
	).lean<{ name: string }[]>();
	return titles.some((item) => titleWords(item.name) === words);
}

/** Put a new title on the list. Nobody holds it yet. */
export async function addCommunityTitle({
	by,
	color,
	name,
	reason,
}: CommunityTitleInput & { by: StaffActor }): Promise<CommunityTitle> {
	const key = communityTitleKey(name);
	const added = await withTransaction(async (session) => {
		const known = await findTitleDefinition(key, session);
		if (known || (await wordsTaken(name, session))) {
			throw new DomainError(
				409,
				"COMMUNITY_TITLE_EXISTS",
				"There is already a title with this name."
			);
		}
		const def = await ensureTitleDefinition(
			{ color, key, text: name },
			session
		);
		await logStaffAction(
			by,
			`added the community title ${name} to the list, colour ${def.function} (${reason})`,
			{ session }
		);
		return def;
	});
	// Again after the commit: a read in between kept the old list.
	invalidateItemCaches();
	return toView({ ...added, titleKey: key });
}

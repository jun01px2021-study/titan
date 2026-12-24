// The versions of the balance lists (titantf/titan#1706). A staff vote accepts
// a change by staff (./staff-changes.ts) or one players voted for
// (./suggestion-decisions.ts), or an admin goes back to an older version; each
// adds a version, and the newest one is what the servers load at their next
// map change (./game.ts). Nothing else writes here, so nothing new reaches a
// server before staff accepted it.
import {
	attributesOf,
	balanceDiffs,
	withChange,
} from "@hype/contracts/balance/changes";
import {
	attributeSpelling,
	balanceProblems,
} from "@hype/contracts/balance/limits";
import { tidyText } from "@hype/contracts/balance/line-text";
import {
	BALANCE_VERSIONS_PAGE,
	type BalanceAttribute,
	type BalanceChange,
	type BalanceListDetail,
	type BalanceListId,
	type BalanceServer,
	type BalanceVersionPage,
	type BalanceVersionSource,
	isBanList,
	isBanned,
	isTextList,
	listItem,
} from "@hype/contracts/balance/lists";
import { loadSubtitles } from "@hype/contracts/balance/subtitles";
import { UPDATE_BODY_FORMAT, updatePath } from "@hype/contracts/updates-limits";
import {
	BalanceLoadModel,
	BalanceVersionModel,
	GameServerModel,
	mongoose,
	ProfileModel,
	UpdateEntryModel,
} from "@hype/db";
import { isDuplicateKeyError } from "@hype/db/lib/errors";
import { withTransaction } from "@hype/db/lib/tx";

import { badRequest, HttpError, notFound } from "../../lib/errors";
import { STAFF_PLACE_FIELDS, staffPlace } from "../servers/format";
import { liveHostnames } from "../servers/live-names";
import { freeSlug } from "../updates/slug";
import { balanceNews, weaponNames } from "./news";

type Id = mongoose.Types.ObjectId;
type Session = mongoose.ClientSession;

loadSubtitles();

export const BALANCE_CHANGED = {
	code: "BALANCE_CHANGED",
	description: "Somebody saved a newer version of the list",
	status: 409,
};
export const BALANCE_SAME = {
	code: "BALANCE_SAME",
	description: "The list is like this already",
	status: 409,
};

const NEWS_MS = 7 * 86_400_000;

interface VersionDoc {
	changes: BalanceChange[];
	createdAt: Date;
	createdBy?: Id | null;
	newsId?: Id | null;
	note: string;
	number: number;
	restored: number | null;
	source: BalanceVersionSource;
}

interface LoadDoc {
	loadedAt: Date;
	serverId: Id;
	version: number;
}

/** Version 0 is the config file: nothing differs from it. */
const FILE = { changes: [] as BalanceChange[], number: 0 };

/** The version the servers load. */
export async function liveVersion(
	list: BalanceListId,
	session?: Session
): Promise<{ changes: BalanceChange[]; number: number }> {
	const doc = await BalanceVersionModel.findOne({ list })
		.sort({ number: -1 })
		.select("changes number -_id")
		.session(session ?? null)
		.lean<VersionDoc>();
	return doc ?? FILE;
}

/** What an older version holds; null when there is no such version. */
export async function versionChanges(
	list: BalanceListId,
	number: number,
	session?: Session
): Promise<BalanceChange[] | null> {
	if (number === 0) {
		return FILE.changes;
	}
	const doc = await BalanceVersionModel.findOne({ list, number })
		.select("changes -_id")
		.session(session ?? null)
		.lean<VersionDoc>();
	return doc?.changes ?? null;
}

/* ---------------------------------- reading --------------------------------- */

async function serversOf(list: BalanceListId): Promise<BalanceServer[]> {
	const loads = await BalanceLoadModel.find({ list }).lean<LoadDoc[]>();
	const [servers, names] = await Promise.all([
		GameServerModel.find({ _id: { $in: loads.map((l) => l.serverId) } })
			.select(STAFF_PLACE_FIELDS)
			.lean<(Parameters<typeof staffPlace>[0] & { _id: Id })[]>(),
		liveHostnames(),
	]);
	const loadOf = new Map(loads.map((load) => [String(load.serverId), load]));
	return servers
		.flatMap((server) => {
			const id = String(server._id);
			const load = loadOf.get(id);
			return load
				? {
						hostname: staffPlace(server, names.get(id)).name,
						id,
						loadedAt: load.loadedAt.toISOString(),
						version: load.version,
					}
				: [];
		})
		.sort((a, b) => a.hostname.localeCompare(b.hostname, "en"));
}

export async function balanceList(
	list: BalanceListId,
	/** Of a caller that has just added a version in it. */
	session?: Session
): Promise<BalanceListDetail> {
	const [live, servers] = await Promise.all([
		liveVersion(list, session),
		serversOf(list),
	]);
	return { changes: live.changes, servers, version: live.number };
}

/** Saved versions, newest first; `before` is a version number. */
export async function balanceVersions(
	list: BalanceListId,
	before?: number
): Promise<BalanceVersionPage> {
	const [live, docs] = await Promise.all([
		liveVersion(list),
		// One more than the page: what the oldest one is compared with.
		BalanceVersionModel.find({
			list,
			...(before === undefined ? {} : { number: { $lt: before } }),
		})
			.sort({ number: -1 })
			.limit(BALANCE_VERSIONS_PAGE + 1)
			.lean<VersionDoc[]>(),
	]);
	const page = docs.slice(0, BALANCE_VERSIONS_PAGE);
	const people = await ProfileModel.find({
		userId: { $in: page.flatMap((doc) => doc.createdBy ?? []) },
	})
		.select("userId name")
		.lean<{ name?: string; userId: Id }[]>();
	const nameOf = new Map(people.map((p) => [String(p.userId), p.name ?? ""]));
	return {
		items: page.map((doc, i) => {
			const by = doc.createdBy ? String(doc.createdBy) : null;
			return {
				by:
					by && nameOf.has(by) ? { id: by, name: nameOf.get(by) ?? "" } : null,
				createdAt: doc.createdAt.toISOString(),
				diffs: balanceDiffs(list, docs[i + 1]?.changes ?? [], doc.changes),
				live: doc.number === live.number,
				note: doc.note,
				number: doc.number,
				restored: doc.restored,
				source: doc.source,
			};
		}),
		next:
			docs.length > BALANCE_VERSIONS_PAGE
				? (page.at(-1)?.number ?? null)
				: null,
	};
}

/* ---------------------------------- saving ---------------------------------- */

/** Runs in the transaction of the save: the staff log row belongs to it. */
export type LogBalance = (text: string, session: Session) => Promise<unknown>;

interface Save {
	/**
	 * The version the person looked at; refused when it is not live any more.
	 * Left out by a vote, which puts its change in whatever is live.
	 */
	base?: number;
	list: BalanceListId;
	log: LogBalance;
	note?: string;
	/** Join the caller's transaction (the staff vote that accepts it). */
	session?: Session;
	userId: string;
}

interface NewVersion {
	changes: BalanceChange[];
	restored: number | null;
	source: BalanceVersionSource;
}

const changedMeanwhile = () =>
	new HttpError(
		409,
		BALANCE_CHANGED.code,
		"Somebody saved a newer version. Load the list again and check your change."
	);

function logText(
	list: BalanceListId,
	{ restored, source }: NewVersion,
	number: number
): string {
	const name = isTextList(list) ? `${list} list` : `${list} weapon list`;
	if (source === "rollback") {
		return `rolled the ${name} back to version ${restored} as version ${number}`;
	}
	return source === "vote"
		? `accepted a voted change as version ${number} of the ${name}`
		: `saved version ${number} of the ${name}`;
}

/** The update players read about a new version, in game for a week. */
async function addUpdate(
	list: BalanceListId,
	diffs: Parameters<typeof balanceNews>[1],
	userId: string,
	now: Date,
	session: Session
): Promise<Id> {
	const _id = new mongoose.Types.ObjectId();
	const { body, summary, title } = balanceNews(list, diffs);
	const slug = await freeSlug(title, now);
	await UpdateEntryModel.create(
		[
			{
				_id,
				body: { format: UPDATE_BODY_FORMAT, text: body },
				createdBy: userId,
				date: now,
				game: { endsAt: new Date(now.getTime() + NEWS_MS), startsAt: now },
				slug,
				source: { id: String(_id), kind: "titan", url: updatePath(slug) },
				summary,
				title,
				type: "update",
			},
		],
		{ session }
	);
	return _id;
}

/** Adds a version with its update and staff log row, all or nothing. */
export async function addVersion(
	{ base, list, log, note = "", session: joined, userId }: Save,
	make: (live: BalanceChange[], session: Session) => Promise<NewVersion>
): Promise<BalanceListDetail> {
	const add = async (session: Session) => {
		const live = await liveVersion(list, session);
		if (base !== undefined && live.number !== base) {
			throw changedMeanwhile();
		}
		const next = await make(live.changes, session);
		const diffs = balanceDiffs(list, live.changes, next.changes);
		if (diffs.length === 0) {
			throw new HttpError(409, BALANCE_SAME.code, "This changes nothing.");
		}
		const now = new Date();
		const newsId = await addUpdate(list, diffs, userId, now, session);
		const number = live.number + 1;
		await BalanceVersionModel.create(
			[
				{
					...next,
					createdAt: now,
					createdBy: userId,
					list,
					newsId,
					note,
					number,
				},
			],
			{ session }
		);
		if (next.restored !== null) {
			await endNews(list, next.restored, number, now, session);
		}
		const names = weaponNames(diffs.map(({ name }) => name));
		await log(`${logText(list, next, number)}: ${names}`, session);
	};
	try {
		await (joined ? add(joined) : withTransaction(add));
	} catch (error) {
		throw isDuplicateKeyError(error) ? changedMeanwhile() : error;
	}
	return balanceList(list, joined);
}

/** The versions a roll back undid leave the game; their updates stay listed. */
async function endNews(
	list: BalanceListId,
	restored: number,
	added: number,
	now: Date,
	session: Session
) {
	const undone = await BalanceVersionModel.find({
		list,
		newsId: { $ne: null },
		number: { $gt: restored, $lt: added },
	})
		.select("newsId")
		.session(session)
		.lean<{ newsId: Id }[]>();
	await UpdateEntryModel.updateMany(
		{
			_id: { $in: undone.map((doc) => doc.newsId) },
			"game.endsAt": { $gt: now },
		},
		{ $set: { "game.endsAt": now } },
		{ session }
	);
}

const tidyNumber = (value: string): string =>
	value.trim() === "" ? "" : String(Number(value) + 0);

/** Names as the game has them, numbers without spare zeros. */
const tidy = (
	list: BalanceListId,
	attributes: readonly BalanceAttribute[]
): BalanceAttribute[] =>
	attributes.map(({ name, value }) => ({
		name: attributeSpelling(list, name),
		value: isTextList(list) ? tidyText(value) : tidyNumber(value),
	}));

/** The live changes with `edits` in them; throws when one goes too far. */
export function applyEdits(
	list: BalanceListId,
	live: readonly BalanceChange[],
	edits: readonly BalanceChange[],
	/** Why, for the weapons these edits ban. */
	reason = ""
): BalanceChange[] {
	let changes = [...live];
	const problems: string[] = [];
	for (const edit of edits) {
		const current = attributesOf(list, live, edit.id);
		if (!current) {
			throw badRequest(`This list has no such ${listItem(list)}`, {
				id: edit.id,
			});
		}
		problems.push(...balanceProblems(list, edit.attributes, current));
		changes = withChange(list, changes, {
			attributes: tidy(list, edit.attributes),
			id: edit.id,
			...(reason && isBanList(list) && isBanned(edit.attributes)
				? { reason }
				: {}),
		});
	}
	if (problems.length > 0) {
		throw badRequest(problems[0], { problems });
	}
	return changes;
}

/** Some weapons change; the servers load it at their next map change. */
export const saveBalance = (
	save: Save & { edits: readonly BalanceChange[] }
): Promise<BalanceListDetail> =>
	addVersion(save, (live) =>
		Promise.resolve({
			changes: applyEdits(save.list, live, save.edits, save.note),
			restored: null,
			source: "edit",
		})
	);

/**
 * Back to an older version (0: the file), as a new version. One admin does it,
 * without a vote: it undoes something that is live now.
 */
export const rollBackBalance = (
	save: Save & { to: number }
): Promise<BalanceListDetail> =>
	addVersion(save, async (_live, session) => {
		const changes = await versionChanges(save.list, save.to, session);
		if (!changes) {
			throw notFound("There is no such version");
		}
		return { changes, restored: save.to, source: "rollback" };
	});

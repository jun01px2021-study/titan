/**
 * @mentions on the server (#770): which players a text mentions, and the text
 * with each mention as a link to the player's profile under the name they
 * have now. How a mention is written and read is shared with the site
 * (@hype/contracts/mentions), so the editors, the renderers and the
 * notifications agree.
 */
import {
	isSteamId64,
	MENTION_MAX,
	type Mention,
	mapMentions,
	readMentions,
} from "@hype/contracts/mentions";
import { type mongoose, ProfileModel } from "@hype/db";
import type sanitizeHtml from "sanitize-html";

export interface MentionTarget {
	/** Their picture now (an https URL), for the mention pill (#1046). */
	avatar?: string;
	/** The name the player has now. */
	name: string;
	/** Their Titan+ name colour ("RRGGBB"), for the mention pill (#1046). */
	nameColor?: string;
	steamId: string;
	userId: mongoose.Types.ObjectId;
}

/** The players a page of texts mentions, found once for all of them. */
export interface MentionDirectory {
	/** By SteamID64 (stored mentions). */
	accounts: ReadonlyMap<string, MentionTarget>;
	/** By lower-cased username, legacy id or SteamID64 (typed handles). */
	handles: ReadonlyMap<string, MentionTarget>;
}

export const NO_MENTIONS: MentionDirectory = {
	accounts: new Map(),
	handles: new Map(),
};

/** Mentions one text may link (more stay as typed). */
export const RENDER_MENTION_MAX = 25;
/** Players one lookup may load (a page of posts). */
const LOOKUP_MAX = 250;
const DIGITS_RE = /^\d+$/u;
const LEGACY_ID_RE = /^\d{1,10}$/u;
const USERNAME_COLLATION = { locale: "en", strength: 2 } as const;
const SELECT = {
	avatar: 1,
	legacyId: 1,
	name: 1,
	nameColor: 1,
	steamId: 1,
	userId: 1,
	username: 1,
};

interface ProfileRow {
	avatar?: string | null;
	legacyId?: number | null;
	name?: string | null;
	nameColor?: string | null;
	steamId: string;
	userId: mongoose.Types.ObjectId;
	username?: string | null;
}

interface MentionKeys {
	legacyIds: Set<number>;
	steamIds: Set<string>;
	usernames: Set<string>;
}

/** Sort one mention into the key it is looked up by. */
function addMentionKey(keys: MentionKeys, mention: Mention): void {
	if (mention.kind === "account") {
		keys.steamIds.add(mention.steamId);
	} else if (isSteamId64(mention.handle)) {
		keys.steamIds.add(mention.handle);
	} else if (LEGACY_ID_RE.test(mention.handle)) {
		keys.legacyIds.add(Number(mention.handle));
	} else if (!DIGITS_RE.test(mention.handle)) {
		keys.usernames.add(mention.handle.toLowerCase());
	}
}

/** Finds the players the texts mention (one or two indexed queries). */
export async function lookupMentions(
	texts: readonly string[],
	perText = RENDER_MENTION_MAX
): Promise<MentionDirectory> {
	const keys: MentionKeys = {
		legacyIds: new Set(),
		steamIds: new Set(),
		usernames: new Set(),
	};
	for (const text of texts) {
		for (const mention of readMentions(text, perText)) {
			addMentionKey(keys, mention);
		}
	}
	const { legacyIds, steamIds, usernames } = keys;
	const or: Record<string, unknown>[] = [];
	if (steamIds.size > 0) {
		or.push({ steamId: { $in: [...steamIds].slice(0, LOOKUP_MAX) } });
	}
	if (legacyIds.size > 0) {
		or.push({ legacyId: { $in: [...legacyIds].slice(0, LOOKUP_MAX) } });
	}
	if (or.length === 0 && usernames.size === 0) {
		return NO_MENTIONS;
	}
	const [byId, byUsername] = await Promise.all([
		or.length > 0
			? ProfileModel.find({ $or: or }).select(SELECT).lean<ProfileRow[]>()
			: Promise.resolve([] as ProfileRow[]),
		usernames.size > 0
			? ProfileModel.find({
					username: { $in: [...usernames].slice(0, LOOKUP_MAX) },
				})
					.collation(USERNAME_COLLATION)
					.select(SELECT)
					.lean<ProfileRow[]>()
			: Promise.resolve([] as ProfileRow[]),
	]);
	return directoryOf([...byId, ...byUsername]);
}

/** The found players by account and by every handle they answer to. */
function directoryOf(rows: readonly ProfileRow[]): MentionDirectory {
	const accounts = new Map<string, MentionTarget>();
	const handles = new Map<string, MentionTarget>();
	for (const row of rows) {
		const target: MentionTarget = {
			avatar: row.avatar ?? undefined,
			name: row.name || row.username || row.steamId,
			nameColor: row.nameColor ?? undefined,
			steamId: row.steamId,
			userId: row.userId,
		};
		accounts.set(row.steamId, target);
		handles.set(row.steamId, target);
		if (typeof row.legacyId === "number") {
			handles.set(String(row.legacyId), target);
		}
		if (row.username) {
			handles.set(row.username.toLowerCase(), target);
		}
	}
	return { accounts, handles };
}

/** The player a mention names, if they exist. */
export const mentionTarget = (
	directory: MentionDirectory,
	mention: Mention
): MentionTarget | undefined =>
	mention.kind === "account"
		? directory.accounts.get(mention.steamId)
		: directory.handles.get(mention.handle.toLowerCase());

/**
 * The title that marks a rendered mention link until the sanitizer turns it
 * into `class="mention"` (`mentionAttributes`).
 */
export const MENTION_LINK_TITLE = "mention";

/** Escape text for use inside a Markdown link label. */
const MD_LABEL_RE = /[[\]\\*_`~<>|]/gu;
const mdLabel = (text: string) => text.replace(MD_LABEL_RE, "\\$&");

export const profileHref = (steamId: string): string => `/u/${steamId}`;

/** A picture the pill may show: one https address, nothing that ends the title. */
const AVATAR_RE = /^https:\/\/[^\s"'|()<>\\]{1,300}$/u;
const COLOR_RE = /^[0-9a-f]{6}$/iu;
/** Splits the title's marker, picture and colour. */
const TITLE_SEP = "|";

/**
 * The link's title: the marker, then the player's picture and Titan+ colour
 * when they have them (`mention|<avatar>|<RRGGBB>`). The sanitizer turns it
 * into the pill's data attributes (`mentionAttributes`).
 */
function mentionTitle(target?: Pick<MentionTarget, "avatar" | "nameColor">) {
	const avatar = target?.avatar && AVATAR_RE.test(target.avatar);
	const color = target?.nameColor && COLOR_RE.test(target.nameColor);
	if (!(avatar || color)) {
		return MENTION_LINK_TITLE;
	}
	return [
		MENTION_LINK_TITLE,
		avatar ? target?.avatar : "",
		color ? target?.nameColor?.toLowerCase() : "",
	].join(TITLE_SEP);
}

const mentionLink = (name: string, href: string, target?: MentionTarget) =>
	`[@${mdLabel(name)}](${href} "${mentionTitle(target)}")`;

/**
 * Each mention as a Markdown link to the profile, showing the player's
 * current name. A typed handle nobody has stays as typed; a stored mention
 * not looked up shows the name it was written with.
 */
export function linkMentions(
	markdown: string,
	directory: MentionDirectory,
	href: (steamId: string) => string = profileHref
): string {
	return mapMentions(markdown, (mention) => {
		const target = mentionTarget(directory, mention);
		if (target) {
			return mentionLink(target.name, href(target.steamId), target);
		}
		return mention.kind === "account"
			? mentionLink(mention.name, href(mention.steamId))
			: null;
	});
}

/** A profile link: `/u/<id>` or the forum's `/profiles/<id>`. */
const PROFILE_HREF_RE = /^\/(?:u|profiles)\/7656\d{13}$/u;

/** The attributes a mention link may carry; the sanitizers allow these. */
export const MENTION_DATA_ATTRIBUTES = ["data-avatar", "data-color"];

/**
 * Sanitizer step for a rendered link: a mention link to a profile gets
 * `class="mention"` (highlighted, opens the player's card on the site), and
 * the player's picture and Titan+ colour as `data-avatar` / `data-color`
 * for the pill (#1046).
 */
export function mentionAttributes(
	attribs: sanitizeHtml.Attributes
): sanitizeHtml.Attributes {
	const title: string | undefined = attribs.title;
	const [marker, avatar = "", color = ""] = (title ?? "").split(TITLE_SEP);
	if (marker !== MENTION_LINK_TITLE) {
		return attribs;
	}
	const { title: _title, ...rest } = attribs;
	const href: string | undefined = rest.href;
	if (!(href && PROFILE_HREF_RE.test(href))) {
		return rest;
	}
	return {
		...rest,
		class: "mention",
		...(AVATAR_RE.test(avatar) ? { "data-avatar": avatar } : {}),
		...(COLOR_RE.test(color) ? { "data-color": color } : {}),
	};
}

/** The ids of the players a text mentions, each once, at most MENTION_MAX. */
export async function mentionedUserIds(
	text: string,
	directory?: MentionDirectory
): Promise<mongoose.Types.ObjectId[]> {
	const mentions = readMentions(text, MENTION_MAX);
	if (mentions.length === 0) {
		return [];
	}
	const found = directory ?? (await lookupMentions([text], MENTION_MAX));
	const seen = new Set<string>();
	const ids: mongoose.Types.ObjectId[] = [];
	for (const mention of mentions) {
		const target = mentionTarget(found, mention);
		if (target && !seen.has(String(target.userId))) {
			seen.add(String(target.userId));
			ids.push(target.userId);
		}
	}
	return ids;
}

/**
 * The players `text` mentions that `previous` did not: an edit tells only
 * those, never anyone a second time.
 */
export async function newlyMentionedUserIds(
	text: string,
	previous = ""
): Promise<mongoose.Types.ObjectId[]> {
	if (readMentions(text, MENTION_MAX).length === 0) {
		return [];
	}
	const directory = await lookupMentions([text, previous], MENTION_MAX);
	const [now, before] = await Promise.all([
		mentionedUserIds(text, directory),
		previous ? mentionedUserIds(previous, directory) : Promise.resolve([]),
	]);
	const old = new Set(before.map(String));
	return now.filter((id) => !old.has(String(id)));
}

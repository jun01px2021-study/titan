// One batched Profile + User lookup for every "author card" (name, avatar,
// colour, level, badge). Packages map a UserCard onto their own wire DTO
// (forum ForumAuthor, chat ChatAuthor, social AuthorSummary, workshop
// AuthorView) instead of each re-querying and re-deriving badge/level rules.
import { highestRole, type Role } from "@hype/auth";
import { plainPlayerName } from "@hype/contracts/colour-codes";
import type { FlairLoadout } from "@hype/contracts/flair-catalog";
import type { GuildTagRef } from "@hype/contracts/guilds";
import type { NameTags } from "@hype/contracts/name-tags";
import type { TitleRef } from "@hype/contracts/titles-catalog";
import { mongoose, ProfileModel, UserModel } from "@hype/db";

import {
	FLAIR_PROFILE_FIELD,
	flairRefOf,
	UNUSUAL_PROFILE_FIELD,
} from "../flair/ref";
import {
	activeLoadoutPreset,
	loadNameTags,
	NAME_TAG_PROFILE_FIELD,
} from "../inventory/name-tags";
import { loadTitleChips, titleRefOf } from "../titles/holders";
import { isPlusActive, type UserBadge, userBadge } from "./badges";
import {
	BIRTHDAY_PROFILE_FIELDS,
	isBirthdayToday,
	type StoredBirthday,
} from "./birthday";
import { type ContributorMark, loadPlayerMarks } from "./player-marks";
import { levelTag, type ShownLevelSource } from "./shown-level";

export {
	isPlusActive,
	MASTER_STEAM_ID,
	USER_BADGE_LABELS,
	type UserBadge,
	userBadge,
} from "./badges";

export interface UserCard {
	avatar: string;
	badge: UserBadge | null;
	/** True while it is this player's birthday (core/birthday.ts). */
	birthday: boolean;
	/** The Contributor mark beside the name (#766, core/player-marks.ts). */
	contributor?: ContributorMark | null;
	/** Equipped flair ids, null when nothing is worn (services/flair/ref.ts). */
	flair: FlairLoadout | null;
	/** Their guild's tag and emblem beside the name (#766), null outside one. */
	guild?: GuildTagRef | null;
	/** False when only the auth user exists (no Profile row yet). */
	hasProfile: boolean;
	legacyId: number | string | null;
	/** Level since the last rebirth (core/shown-level.ts). */
	level: number;
	name: string;
	nameColor: string;
	plus: boolean;
	plusUntil: Date | null;
	/** Rainbow name in chat (#168); absent when off or without Titan+. */
	rainbowName?: boolean;
	/** Rebirths so far: the R mark beside the level (#675). Absent without one. */
	rebirths?: number;
	role: Role;
	/** Stored role string as-is (for package-specific rules). */
	roleRaw: string | null;
	/** Lifetime XP. */
	score: number;
	steamId: string;
	/** Name tags of the active loadout preset, null when none is worn. */
	tags: NameTags | null;
	/** The title beside their name right now (titles/holders.ts), undefined without one. */
	title: TitleRef | undefined;
	/** Staff gone undercover (#1242): no staff badge; `role` stays the real one for staff tools. */
	undercover: boolean;
	userId: string;
	username: string | null;
}

/**
 * The name every card carries: without the chat colour codes some players keep
 * in their Steam name (`<#ef8141>Name`), so no page has to remember to strip
 * them. A name that is only a code stays as written, so it is never empty.
 */
export const shownName = (name: string | null | undefined): string =>
	plainPlayerName(name) || (name ?? "");

interface ProfileRow {
	avatar?: string;
	birthday?: StoredBirthday | null;
	chatRainbowName?: boolean;
	flair?: unknown;
	gameSettings?: unknown;
	legacyId?: number | string | null;
	name?: string;
	nameColor?: string;
	plusUntil?: Date | null;
	rebirth?: ShownLevelSource["rebirth"];
	score?: number;
	settings?: { timezone?: string | null; undercover?: boolean | null } | null;
	steamId: string;
	userId: mongoose.Types.ObjectId;
	username?: string | null;
	wardrobe?: unknown;
}

interface UserRow {
	_id: mongoose.Types.ObjectId;
	image?: string | null;
	name?: string;
	role?: string | null;
	steamId?: string | null;
}

const PROFILE_FIELDS = `userId steamId name avatar nameColor chatRainbowName score rebirth plusUntil username legacyId settings.undercover ${FLAIR_PROFILE_FIELD} ${UNUSUAL_PROFILE_FIELD} ${BIRTHDAY_PROFILE_FIELDS} ${NAME_TAG_PROFILE_FIELD}`;

function toCard(
	userId: string,
	profile: ProfileRow | undefined,
	user: UserRow | undefined,
	now: number
): UserCard {
	const roleRaw = user?.role ?? null;
	const plusUntil = profile?.plusUntil ?? null;
	const score = profile?.score ?? 0;
	const undercover = Boolean(profile?.settings?.undercover);
	return {
		avatar: profile?.avatar || user?.image || "",
		badge: userBadge(undercover ? null : roleRaw, plusUntil, now),
		birthday: isBirthdayToday(profile, new Date(now)),
		flair: flairRefOf(profile),
		hasProfile: Boolean(profile),
		legacyId: profile?.legacyId ?? null,
		...levelTag(profile),
		name: shownName(profile?.name || user?.name) || "Unknown",
		nameColor: profile?.nameColor ?? "",
		plus: isPlusActive(plusUntil, now),
		plusUntil,
		...(profile?.chatRainbowName && isPlusActive(plusUntil, now)
			? { rainbowName: true }
			: {}),
		role: highestRole(roleRaw),
		roleRaw,
		score,
		steamId: profile?.steamId ?? user?.steamId ?? "",
		tags: null,
		title: titleRefOf(userId) ?? undefined,
		undercover,
		userId,
		username: profile?.username ?? null,
	};
}

/**
 * Fill `tags`, `contributor` and `guild` of the cards (one batched read each
 * for the whole list).
 */
async function withTags(
	cards: Map<string, UserCard>,
	profiles: ProfileRow[]
): Promise<Map<string, UserCard>> {
	const [tags, marks] = await Promise.all([
		loadNameTags(
			profiles.map((p) => ({
				preset: activeLoadoutPreset(p.gameSettings),
				userId: p.userId,
			}))
		),
		loadPlayerMarks([...cards.values()].map((card) => card.userId)),
	]);
	for (const card of cards.values()) {
		card.tags = tags.get(card.userId) ?? null;
		const mark = marks.get(card.userId);
		card.contributor = mark?.contributor ?? null;
		card.guild = mark?.guild ?? null;
	}
	return cards;
}

/**
 * Batch-load cards keyed by user id string (`by: "userId"`, default) or by
 * SteamID64 (`by: "steamId"`). Ids with neither a profile nor a user are
 * absent from the map; callers pick their own placeholder.
 */
export async function loadUserCards(
	ids: Iterable<string | mongoose.Types.ObjectId | null | undefined>,
	{ by = "userId" }: { by?: "userId" | "steamId" } = {}
): Promise<Map<string, UserCard>> {
	const unique = [
		...new Set(
			[...ids]
				.filter((id): id is string | mongoose.Types.ObjectId => Boolean(id))
				.map(String)
		),
	];
	const cards = new Map<string, UserCard>();
	if (unique.length === 0) {
		return cards;
	}
	const now = Date.now();
	// The worn titles, fresh also outside a request (chat, jobs).
	await loadTitleChips(new Date(now));
	if (by === "steamId") {
		const profiles = await ProfileModel.find({ steamId: { $in: unique } })
			.select(PROFILE_FIELDS)
			.lean<ProfileRow[]>();
		const users = await UserModel.find({
			_id: { $in: profiles.map((p) => p.userId) },
		})
			.select("role name image steamId")
			.lean<UserRow[]>();
		const userById = new Map(users.map((u) => [String(u._id), u]));
		for (const p of profiles) {
			const userId = String(p.userId);
			cards.set(p.steamId, toCard(userId, p, userById.get(userId), now));
		}
		return withTags(cards, profiles);
	}
	const objectIds = unique
		.filter((id) => mongoose.Types.ObjectId.isValid(id))
		.map((id) => new mongoose.Types.ObjectId(id));
	if (objectIds.length === 0) {
		return cards;
	}
	const [profiles, users] = await Promise.all([
		ProfileModel.find({ userId: { $in: objectIds } })
			.select(PROFILE_FIELDS)
			.lean<ProfileRow[]>(),
		UserModel.find({ _id: { $in: objectIds } })
			.select("role name image steamId")
			.lean<UserRow[]>(),
	]);
	const profileByUser = new Map(profiles.map((p) => [String(p.userId), p]));
	const userById = new Map(users.map((u) => [String(u._id), u]));
	for (const id of objectIds) {
		const key = String(id);
		const profile = profileByUser.get(key);
		const user = userById.get(key);
		if (profile || user) {
			cards.set(key, toCard(key, profile, user, now));
		}
	}
	return withTags(cards, profiles);
}

/** Profile-only card (no role/level) for casino, coinflip, market, challenges and events. */
export interface ProfileCard {
	avatar: string;
	/** Equipped flair ids, null when nothing is worn (services/flair/ref.ts). */
	flair: FlairLoadout | null;
	legacyId: number | string | null;
	/** Display name (`shownName`); "" when unset (callers choose their placeholder). */
	name: string;
	nameColor: string;
	steamId: string;
	userId: string;
}

/**
 * Batch-load profile cards keyed by user id string (`by: "userId"`, default)
 * or by SteamID64 (`by: "steamId"`). Pass `session` to read inside a
 * transaction. Ids without a Profile are absent from the map.
 */
export async function loadProfileCards(
	ids: Iterable<string | mongoose.Types.ObjectId | null | undefined>,
	{
		by = "userId",
		session,
	}: { by?: "userId" | "steamId"; session?: mongoose.ClientSession | null } = {}
): Promise<Map<string, ProfileCard>> {
	const unique = [
		...new Set(
			[...ids]
				.filter((id): id is string | mongoose.Types.ObjectId => Boolean(id))
				.map(String)
		),
	];
	const cards = new Map<string, ProfileCard>();
	const userIds = unique
		.filter((id) => mongoose.Types.ObjectId.isValid(id))
		.map((id) => new mongoose.Types.ObjectId(id));
	if ((by === "steamId" ? unique : userIds).length === 0) {
		return cards;
	}
	const filter: Record<string, unknown> =
		by === "steamId"
			? { steamId: { $in: unique } }
			: { userId: { $in: userIds } };
	const rows = await ProfileModel.find(
		filter,
		{
			avatar: 1,
			[FLAIR_PROFILE_FIELD]: 1,
			legacyId: 1,
			name: 1,
			nameColor: 1,
			plusUntil: 1,
			steamId: 1,
			[UNUSUAL_PROFILE_FIELD]: 1,
			userId: 1,
		},
		{ session: session ?? undefined }
	).lean<ProfileRow[]>();
	for (const p of rows) {
		cards.set(by === "steamId" ? p.steamId : String(p.userId), {
			avatar: p.avatar ?? "",
			flair: flairRefOf(p),
			legacyId: p.legacyId ?? null,
			name: shownName(p.name),
			nameColor: p.nameColor ?? "",
			steamId: p.steamId,
			userId: String(p.userId),
		});
	}
	return cards;
}

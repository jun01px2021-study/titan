// Wire shapes of the guilds package (explicit DTOs, string ids, ISO dates).

import type {
	GuildPendingDto,
	GuildPlayer,
	GuildSummary,
	GuildTagRef,
} from "@hype/contracts/guilds";
import type {
	GuildJoinMode,
	GuildPendingKind,
	GuildRank,
} from "@hype/contracts/guilds-limits";
import { type BannerPattern, guildSeats } from "@hype/contracts/guilds-rules";
import type { mongoose } from "@hype/db";
import { createdIsoOf, isoOrNull } from "@hype/db/lib/created-at";

type ObjectId = mongoose.Types.ObjectId;

export interface GuildLean {
	_id: ObjectId;
	color: string;
	createdAt?: Date;
	description?: string;
	emblem: string;
	joinMode: GuildJoinMode;
	/** Guild level of `xp`; absent on rows from before guild XP. */
	level?: number;
	memberCount?: number;
	name: string;
	nameKey: string;
	ownerId: ObjectId;
	/** The banner pattern the owner picked. */
	pattern?: BannerPattern | null;
	playtime?: number;
	score?: number;
	seasonNumber?: number;
	seasonPoints?: number;
	seasonScore?: number;
	seasonXp?: number;
	/** Member cap; absent on rows from before seats (read through guildSeats). */
	seats?: number;
	statsAt?: Date | null;
	tag: string;
	/** Guild XP the members added (#245). */
	xp?: number;
}

export interface MemberLean {
	_id: ObjectId;
	guildId: ObjectId;
	joinedAt?: Date;
	rank: GuildRank;
	steamId?: string;
	userId: ObjectId;
}

export interface PendingLean {
	_id: ObjectId;
	byId?: ObjectId | null;
	createdAt?: Date;
	expiresAt: Date;
	guildId: ObjectId;
	kind: GuildPendingKind;
	steamId?: string;
	userId: ObjectId;
}

/** Seconds to hours with one decimal. */
export const hours = (seconds: number): number =>
	Math.round((seconds / 3600) * 10) / 10;

const HEX_COLOR = /^#?[0-9a-f]{3,8}$/i;

/** A plain hex colour with its `#`, or "" (name colours are user data). */
export const safeColor = (value: string | null | undefined): string => {
	if (!(value && HEX_COLOR.test(value))) {
		return "";
	}
	return value.startsWith("#") ? value : `#${value}`;
};

/** A pending request without a stored expiry counts as already expired. */
const EXPIRED = new Date(0).toISOString();

export function toSummary(
	f: GuildLean,
	position: number | null = null
): GuildSummary {
	return {
		color: f.color,
		createdAt: createdIsoOf(f),
		emblem: f.emblem,
		guildXp: f.xp ?? 0,
		id: String(f._id),
		joinMode: f.joinMode,
		memberCap: guildSeats(f.seats),
		memberCount: f.memberCount ?? 0,
		name: f.name,
		pattern: f.pattern ?? null,
		playtimeHours: hours(f.playtime ?? 0),
		position,
		score: f.score ?? 0,
		season: f.seasonNumber || null,
		seasonPoints: f.seasonPoints ?? 0,
		seasonScore: f.seasonScore ?? 0,
		seasonXp: f.seasonXp ?? 0,
		tag: f.tag,
	};
}

/** The tag chip; with the emblem when the row has it (#766). */
export const toTagRef = (
	f: Pick<GuildLean, "color" | "name" | "tag"> & { emblem?: string | null }
) =>
	({
		color: f.color,
		...(f.emblem ? { emblem: f.emblem } : {}),
		name: f.name,
		tag: f.tag,
	}) satisfies GuildTagRef;

export function toPendingDto(
	p: PendingLean,
	player: GuildPlayer
): GuildPendingDto {
	return {
		createdAt: createdIsoOf(p),
		expiresAt: isoOrNull(p.expiresAt) ?? EXPIRED,
		id: String(p._id),
		kind: p.kind,
		player,
	};
}

/** Summary projection (everything the list and the chips need). */
export const SUMMARY_FIELDS =
	"name nameKey tag color emblem joinMode memberCount seats score playtime seasonNumber seasonPoints seasonScore seasonXp statsAt ownerId createdAt xp pattern";

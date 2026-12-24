// How staff see a ban appeal (#1629): its row in the list, a ban in words and
// the staff vote. ./ban-appeals.ts reads the records.
import type {
	AdminBanAppealRow,
	AppealBan,
	BanAppealVote,
} from "@hype/contracts/admin-ban-appeals";
import { isOpenBanAppeal } from "@hype/contracts/ban-appeal";
import type { BanReviewChoice } from "@hype/contracts/ban-reviews";
import { plainPlayerName } from "@hype/contracts/colour-codes";
import type { mongoose } from "@hype/db";

import type { AppealBanSnapshot, AppealRow } from "../support/ban-appeal-store";
import type { PersonSummary } from "../support/people";
import type { ActiveBanRow } from "./ban-review-cases";
import { tally } from "./ban-review-notify";
import { scopeLabel } from "./server-choices";

type Id = string | mongoose.Types.ObjectId;
type ObjectId = mongoose.Types.ObjectId;

/** A name as text: without the chat colour tags some players keep in it. */
export const nameOf = (people: Map<string, PersonSummary>, id: Id): string =>
	plainPlayerName(people.get(String(id))?.name) || "Unknown";

export const staffRef = (
	people: Map<string, PersonSummary>,
	id: Id | null | undefined
): AppealBan["bannedBy"] =>
	id ? { id: String(id), name: nameOf(people, id) } : null;

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"}`;

/** "Permanent", "14 days", "3 hours": how long a ban was given for. */
function banSpanText(from: Date | null, to: Date | null): string {
	if (!to) {
		return "Permanent";
	}
	if (!from) {
		return "Temporary";
	}
	const minutes = Math.max(1, (to.getTime() - from.getTime()) / 60_000);
	if (minutes >= 1440) {
		return plural(Math.round(minutes / 1440), "day");
	}
	return minutes >= 60
		? plural(Math.round(minutes / 60), "hour")
		: plural(Math.round(minutes), "minute");
}

/** The ban fields every source here has. */
export interface BanFields extends AppealBanSnapshot {
	revokedAt?: Date | null;
}

export const banView = (
	ban: BanFields,
	people: Map<string, PersonSummary>,
	scope: string
): AppealBan => {
	const expiresAt = ban.permanent ? null : (ban.expiresAt ?? null);
	return {
		bannedBy: staffRef(people, ban.bannedById),
		expiresAt: expiresAt?.toISOString() ?? null,
		id: ban.banId ? String(ban.banId) : null,
		issuedAt: ban.issuedAt?.toISOString() ?? null,
		length: banSpanText(ban.issuedAt ?? null, expiresAt),
		permanent: ban.permanent === true,
		reason: ban.reason ?? "",
		revokedAt: ban.revokedAt?.toISOString() ?? null,
		scope,
	};
};

/** The words of each server scope, looked up once per scope. */
export async function scopeWords(
	bans: readonly BanFields[]
): Promise<(ban: BanFields) => string> {
	const keyOf = (ban: BanFields) => (ban.servers ?? []).join(",");
	const scopes = new Map(bans.map((b) => [keyOf(b), b.servers ?? null]));
	const words = new Map(
		await Promise.all(
			[...scopes].map(
				async ([key, servers]) => [key, await scopeLabel(servers)] as const
			)
		)
	);
	return (ban) => words.get(keyOf(ban)) ?? "all servers";
}

export const rowFields = (row: ActiveBanRow): BanFields => ({
	bannedById: row.bannedById,
	banId: row._id,
	expiresAt: row.expiresAt,
	issuedAt: row.createdAt,
	permanent: row.permanent,
	reason: row.reason,
	servers: row.servers,
});

export function rowView(
	appeal: AppealRow,
	people: Map<string, PersonSummary>,
	scopeOf: (ban: BanFields) => string
): AdminBanAppealRow {
	const p = people.get(String(appeal.userId));
	return {
		ban: appeal.ban ? banView(appeal.ban, people, scopeOf(appeal.ban)) : null,
		createdAt: appeal.createdAt.toISOString(),
		id: String(appeal._id),
		lastMessageAt: appeal.lastMessageAt.toISOString(),
		number: appeal.number,
		player: {
			avatar: p?.avatar || null,
			id: String(appeal.userId),
			name:
				plainPlayerName(
					p && p.name !== "Unknown" ? p.name : appeal.playerName
				) || "Unknown",
			role: p?.role ?? "user",
			steamId: p?.steamId ?? appeal.steamId ?? null,
		},
		status: appeal.status,
		waiting: isOpenBanAppeal(appeal.status) && appeal.lastMessageStaff !== true,
	};
}

export interface VoteRow {
	_id: ObjectId;
	required: number;
	status: string;
	votes: {
		choice: BanReviewChoice;
		createdAt: Date;
		reason: string;
		voterId: ObjectId;
	}[];
}

export const voteView = (
	row: VoteRow,
	people: Map<string, PersonSummary>
): BanAppealVote => ({
	id: String(row._id),
	...tally(row.votes),
	open: row.status === "open",
	required: row.required,
	votes: row.votes.map((v) => ({
		choice: v.choice,
		createdAt: v.createdAt.toISOString(),
		reason: v.reason,
		voter: nameOf(people, v.voterId),
	})),
});

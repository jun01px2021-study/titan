// What is on record about a banned player: the reports that name them. Staff
// read it next to a ban appeal and next to a vote on a ban.
import type { BanAppealEvidence } from "@hype/contracts/admin-ban-appeals";
import { REPORTS_PATH } from "@hype/contracts/admin-reports";
import { type mongoose, PlayerReportModel, ProfileModel } from "@hype/db";
import { escapeRegex } from "@hype/db/lib/text";

import { excerpt } from "../../lib/sanitize";

type ObjectId = mongoose.Types.ObjectId;

const EVIDENCE_MAX = 20;
const EVIDENCE_TEXT = 300;
const PLAYER_REPORT_CATEGORY = "Player Report";

/** Player reports that name the player or their SteamID. */
export async function reportsAbout({
	playerName,
	steamId,
	userId,
}: {
	/** Their name when the ban or the appeal was written down. */
	playerName?: string | null;
	steamId?: string | null;
	userId: ObjectId;
}): Promise<BanAppealEvidence[]> {
	const profile = await ProfileModel.findOne({ userId }, { nickname: 1 }).lean<{
		nickname?: string | null;
	}>();
	const names = [profile?.nickname, playerName].flatMap((name) => {
		const clean = name?.trim().toLowerCase();
		return clean ? [clean] : [];
	});
	const or = [
		...(names.length > 0
			? [{ "ref.id": { $in: names }, "ref.type": "player" as const }]
			: []),
		...(steamId
			? [
					{ "ref.steamId": steamId, "ref.type": "player" as const },
					{ message: { $regex: escapeRegex(steamId) } },
				]
			: []),
	];
	if (or.length === 0) {
		return [];
	}
	const rows = await PlayerReportModel.find(
		{ $or: or, category: PLAYER_REPORT_CATEGORY },
		{ createdAt: 1, message: 1, number: 1, subject: 1 }
	)
		.sort({ number: -1 })
		.limit(EVIDENCE_MAX)
		.lean<
			{
				_id: ObjectId;
				createdAt: Date;
				message?: string;
				number: number;
				subject: string;
			}[]
		>();
	return rows.map((r) => ({
		createdAt: r.createdAt.toISOString(),
		href: `${REPORTS_PATH}/${r.number}`,
		id: String(r._id),
		text: excerpt(r.message ?? "", EVIDENCE_TEXT),
		title: r.subject,
	}));
}

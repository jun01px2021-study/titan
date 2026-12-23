// The members' rival and trophy read (GET /api/guilds/:tag/rival-trophies,
// and the rivalry and trophies on last week's results) in the HQ's shapes.
// Looks only: a trophy is a thing on the shelf, it pays nothing.

import type {
	GuildRivalDto,
	GuildRivalTrophies,
	GuildTrophy,
} from "@hype/contracts/guild-rivals";
import { weekNumber } from "@hype/contracts/guilds-week";
import type { HqWeekly, Rival, Trophy } from "../types";
import { engravedWeek, ordinal } from "../words";

const PLACES: Partial<Record<GuildTrophy["kind"], number>> = {
	"week-1": 1,
	"week-2": 2,
	"week-3": 3,
};

export const rivalFrom = (dto: GuildRivalDto): Rival => ({
	guild: dto.guild,
	matchedOn: dto.matchedOn,
	memberCount: dto.memberCount,
	ourScore: dto.ourScore,
	theirScore: dto.theirScore,
});

/** The line under a trophy: "2nd of 12", the contract, "beat [TAG]". */
function noteOf(dto: GuildTrophy): string {
	const place = PLACES[dto.kind];
	if (place !== undefined) {
		return dto.of ? `${ordinal(place)} of ${dto.of}` : ordinal(place);
	}
	if (dto.kind === "rival-cup") {
		return dto.rivalTag ? `beat [${dto.rivalTag}]` : "Rival Cup";
	}
	return dto.contract ?? "Gold contract";
}

export const trophyFrom = (dto: GuildTrophy): Trophy => ({
	engraved: engravedWeek(new Date(dto.weekStart).getTime()),
	id: dto.id,
	kind: dto.kind,
	label: `Week ${weekNumber(new Date(dto.weekStart).getTime())}`,
	note: noteOf(dto),
	wonAt: dto.wonAt,
});

/** The HQ parts the read fills: this week's rival and the shelf. */
export const hqRivalParts = (
	dto: GuildRivalTrophies
): Pick<HqWeekly, "rival" | "rivalPicked" | "trophies"> => ({
	rival: dto.rival ? rivalFrom(dto.rival) : null,
	rivalPicked: dto.matched,
	trophies: dto.trophies.map(trophyFrom),
});

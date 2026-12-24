// The people a staff vote shows: voters, who opened it, who it is about.

import { plainPlayerName } from "@hype/contracts/colour-codes";
import type { StaffVotePerson } from "@hype/contracts/staff-votes";
import type { mongoose } from "@hype/db";

import type { PersonSummary } from "../support/people";

type Id = string | mongoose.Types.ObjectId;

export const votePerson = (
	people: Map<string, PersonSummary>,
	id: Id,
	fallback = "Unknown"
): StaffVotePerson => {
	const p = people.get(String(id));
	return {
		avatar: p?.avatar || null,
		id: String(id),
		name:
			plainPlayerName(p && p.name !== "Unknown" ? p.name : fallback) ||
			"Unknown",
		steamId: p?.steamId || null,
	};
};

export const maybeVotePerson = (
	people: Map<string, PersonSummary>,
	id: Id | null | undefined
): StaffVotePerson | null => (id ? votePerson(people, id) : null);

/** Voters of an open vote who have not voted yet. */
export const stillToVote = (
	doc: {
		eligibleIds: Id[];
		status: string;
		votes: { voterId: Id }[];
	},
	people: Map<string, PersonSummary>
): StaffVotePerson[] => {
	if (doc.status !== "open") {
		return [];
	}
	const voted = new Set(doc.votes.map((v) => String(v.voterId)));
	return doc.eligibleIds
		.filter((id) => !voted.has(String(id)))
		.map((id) => votePerson(people, id));
};
